/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as http from "../http.js";
import type * as lib_daytonaRunner from "../lib/daytonaRunner.js";
import type * as lib_flowMath from "../lib/flowMath.js";
import type * as lib_leanGate from "../lib/leanGate.js";
import type * as lib_mastraLoop from "../lib/mastraLoop.js";
import type * as lib_proofCoach from "../lib/proofCoach.js";
import type * as lib_starters from "../lib/starters.js";
import type * as loopEngine from "../loopEngine.js";
import type * as runLoop from "../runLoop.js";
import type * as workspaces from "../workspaces.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  http: typeof http;
  "lib/daytonaRunner": typeof lib_daytonaRunner;
  "lib/flowMath": typeof lib_flowMath;
  "lib/leanGate": typeof lib_leanGate;
  "lib/mastraLoop": typeof lib_mastraLoop;
  "lib/proofCoach": typeof lib_proofCoach;
  "lib/starters": typeof lib_starters;
  loopEngine: typeof loopEngine;
  runLoop: typeof runLoop;
  workspaces: typeof workspaces;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
