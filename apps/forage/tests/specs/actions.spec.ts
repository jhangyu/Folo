import type { ApiEndpointSpec } from "./auth.spec"

/**
 * API specs for /actions endpoints
 * Reference: docs/logs/2026-06-24/backend-api-requirements.md Section 10
 * Source route: apps/forage/src/routes/actions.ts
 *
 * ActionItem fields: name, condition: ActionFilterItem[][], result: { webhooks?, rewriteRules?, blockRules?, disabled? }
 * ActionFilterItem fields: field, operator, value
 */
export const actionsSpecs: ApiEndpointSpec[] = [
  // ──────────────────────────────────────────────
  // GET /actions — get all automation rules
  // ──────────────────────────────────────────────
  {
    method: "GET",
    path: "/actions",
    description: "Retrieve all automation rules for the authenticated user",
    cases: [
      {
        name: "happy path — returns rules array for user with existing rules",
        auth: true,
        request: {},
        expectedStatus: 200,
        expectedBody: {
          code: 0,
          data: {
            rules: [
              {
                name: "Auto-read tech news",
                condition: [[{ field: "title", operator: "contains", value: "tech" }]],
                result: {
                  blockRules: [],
                  disabled: false,
                },
              },
            ],
          },
        },
      },
      {
        name: "happy path — returns null when user has no automation rules",
        auth: true,
        request: {},
        expectedStatus: 200,
        expectedBody: {
          code: 0,
          data: null,
        },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {},
        expectedStatus: 401,
      },
    ],
  },

  // ──────────────────────────────────────────────
  // PUT /actions — save/update all rules
  // ──────────────────────────────────────────────
  {
    method: "PUT",
    path: "/actions",
    description: "Save or replace all automation rules for the authenticated user",
    cases: [
      {
        name: "happy path — saves a single well-formed rule",
        auth: true,
        request: {
          body: {
            rules: [
              {
                name: "Auto-read tech news",
                condition: [[{ field: "title", operator: "contains", value: "tech" }]],
                result: {
                  blockRules: [],
                  disabled: false,
                },
              },
            ],
          },
        },
        expectedStatus: 200,
        expectedBody: {
          code: 0,
          data: {},
        },
      },
      {
        name: "happy path — saves rule with webhook and rewrite rules",
        auth: true,
        request: {
          body: {
            rules: [
              {
                name: "Webhook on new entry",
                condition: [[{ field: "feed_title", operator: "equals", value: "Hacker News" }]],
                result: {
                  webhooks: ["https://hooks.example.com/notify"],
                  rewriteRules: [{ from: "http://", to: "https://" }],
                  disabled: false,
                },
              },
            ],
          },
        },
        expectedStatus: 200,
        expectedBody: {
          code: 0,
          data: {},
        },
      },
      {
        name: "happy path — saves empty rules array (clears all rules)",
        auth: true,
        request: {
          body: {
            rules: [],
          },
        },
        expectedStatus: 200,
        expectedBody: {
          code: 0,
          data: {},
        },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          body: {
            rules: [],
          },
        },
        expectedStatus: 401,
      },
      {
        name: "validation error — missing rules field returns 400",
        auth: true,
        request: {
          body: {},
        },
        expectedStatus: 400,
        expectedBody: {
          code: 400,
          message: "rules array is required",
        },
      },
      {
        name: "validation error — rules is not an array returns 400",
        auth: true,
        request: {
          body: {
            rules: "not-an-array",
          },
        },
        expectedStatus: 400,
        expectedBody: {
          code: 400,
          message: "rules array is required",
        },
      },
      {
        name: "validation error — rule missing required name field returns 400",
        auth: true,
        request: {
          body: {
            rules: [
              {
                condition: [[{ field: "title", operator: "contains", value: "tech" }]],
                result: { disabled: false },
              },
            ],
          },
        },
        expectedStatus: 400,
        expectedBody: {
          code: 400,
          message: "rules array is required",
        },
      },
      {
        name: "validation error — webhooks array exceeds max 20 items returns 400",
        auth: true,
        request: {
          body: {
            rules: [
              {
                name: "Too many webhooks",
                condition: [[{ field: "title", operator: "contains", value: "x" }]],
                result: {
                  webhooks: Array.from({ length: 21 }, (_, i) => `https://hook${i}.example.com`),
                },
              },
            ],
          },
        },
        expectedStatus: 400,
        expectedBody: {
          code: 400,
          message: "rules array is required",
        },
      },
    ],
  },
]
