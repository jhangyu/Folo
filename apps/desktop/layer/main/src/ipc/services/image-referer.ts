import type { IpcContext } from "electron-ipc-decorator"
import { IpcMethod, IpcService } from "electron-ipc-decorator"

import { clearImageReferers, setImageReferers } from "../../lib/image-referer-registry"

export class ImageRefererService extends IpcService {
  static override readonly groupName = "imageReferer"

  @IpcMethod()
  register(_context: IpcContext, pairs: [string, string][]): void {
    setImageReferers(pairs)
  }

  @IpcMethod()
  clear(_context: IpcContext, urls: string[]): void {
    clearImageReferers(urls)
  }
}
