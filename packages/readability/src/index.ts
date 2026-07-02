import { Readability } from "@mozilla/readability"
import chardet from "chardet"
import DOMPurify from "dompurify"
import { parseHTML } from "linkedom/worker"

const isDev = process.env.NODE_ENV === "development"

const userAgents =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36"

type ElementWithHref = { href: string }
type ElementWithSrc = { src: string }

// For avoiding xss attack from readability, the raw document string should be sanitized.
// The xss attack in electron may lead to more serious outcomes than browser environment.
// It may allows remotely execute malicious scripts in main process.
// Before the sanitizing, the DOMPurify requires a `window` environment provided by linkedom.
function sanitizeHTMLString(dirtyDocumentString: string) {
  const parser = parseHTML(dirtyDocumentString)
  const purify = DOMPurify(parser.window)
  // How do DOMPurify changes the origin html structure,
  // You can refer its document https://github.com/cure53/DOMPurify?tab=readme-ov-file#can-i-configure-dompurify
  const sanitizedDocumentString = purify.sanitize(dirtyDocumentString)
  return sanitizedDocumentString
}

/**
 * Decodes the response body of a `fetch` request into a string, ensuring proper character set handling.
 * @throws Will return "Failed to decode response content." if the decoding process encounters any errors.
 */
async function decodeResponseBodyChars(res: Response) {
  // Read the response body as an ArrayBuffer
  const buffer = await res.arrayBuffer()
  // Step 1: Get charset from Content-Type header
  const contentType = res.headers.get("content-type")
  const httpCharset = contentType?.match(/charset=([\w-]+)/i)?.[1]
  // Step 2: Use charset from Content-Type header or fall back to chardet
  const detectedCharset = httpCharset || chardet.detect(Buffer.from(buffer)) || "utf-8"
  // Step 3: Decode the response body using the detected charset
  try {
    const decodedText = new TextDecoder(detectedCharset, { fatal: false }).decode(buffer)
    return decodedText
  } catch {
    return "Failed to decode response content."
  }
}

export async function readability(baseUrl: string) {
  const dirtyDocumentString = await fetch(baseUrl, {
    headers: {
      "User-Agent": userAgents,
      Accept: "text/html",
    },
  }).then(decodeResponseBodyChars)

  return readabilityFromHtml(dirtyDocumentString, baseUrl)
}

/**
 * Parse pre-fetched HTML with readability. Use this when the caller has already
 * fetched the page (e.g. via a SSRF-safe fetch) and wants to avoid a second fetch.
 */
export function readabilityFromHtml(html: string, baseUrl: string) {
  const sanitizedDocumentString = sanitizeHTMLString(html)
  const baseOrigin = new URL(baseUrl).origin

  // FIXME: linkedom does not handle relative addresses in strings. Refer to
  // @see https://github.com/WebReflection/linkedom/issues/153
  // JSDOM handles it correctly, but JSDOM introduces canvas binding.
  const { document } = parseHTML(sanitizedDocumentString)

  const anchors = Array.from(document.querySelectorAll("a")) as ElementWithHref[]
  anchors.forEach((anchor) => {
    anchor.href = replaceRelativeAddress(baseOrigin, anchor.href)
  })
  ;(["img", "audio", "video"] as const).forEach((tag) => {
    const mediaElements = Array.from(document.querySelectorAll(tag)) as ElementWithSrc[]
    mediaElements.forEach((media) => {
      media.src = media.src && replaceRelativeAddress(baseOrigin, media.src)
    })
  })

  const reader = new Readability(document, {
    debug: isDev,
    // keep classes to set the right code language
    // https://github.com/RSSNext/Follow/issues/1058
    keepClasses: true,
  })
  return reader.parse()
}

const replaceRelativeAddress = (baseUrl: string, url: string) => {
  if (url.startsWith("http")) {
    return url
  }
  return new URL(url, baseUrl).href
}
