// 集中配置：环境变量、路径、常量。其他模块只读不改。

import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** 项目根目录（src 的上一级）。默认输出目录挂在它下面。 */
export const PROJECT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export const PKG_VERSION = (() => {
  try {
    const raw = readFileSync(join(PROJECT_ROOT, "package.json"), "utf8");
    return String(JSON.parse(raw).version || "unknown");
  } catch {
    return "unknown";
  }
})();

export const BASE_URL = (process.env.CHATGPT2API_BASE_URL || "http://127.0.0.1:3000/v1").replace(/\/+$/, "");
export const API_KEY = process.env.CHATGPT2API_API_KEY || "";

/**
 * 本项目只做 DSH 侧的封装，接口语义由上游决定，所以在此绑定版本。
 *
 * 兼容基线：图片接口的 SSE 信封帧（object = image.generation.result、data[] 内嵌 b64_json）
 * 自 chatgpt2api 2.1 起提供；更早的逐帧形态也仍被 accept。
 */
export const UPSTREAM = {
  name: "chatgpt2api",
  repo: "https://github.com/zlZayn/chatgpt2api-go",
  source: "https://github.com/basketikun/chatgpt2api",
  baseline: ">= 2.2",
};

/**
 * 启动自检：值还带着 `${credential:…}`，说明宿主没展开模板。
 *
 * 配置里只写引用、值放凭据库，靠的是 DSH 的 `expandTemplates`。
 * 它没生效时上游只会回 401，报错文本看不出真正原因，所以这里先说清楚。
 */
export function apiKeyProblem(key = API_KEY) {
  if (!key) return "api key not set";
  if (key.includes("${credential:")) {
    return "api key is still an unexpanded ${credential:…} template; set expandTemplates: true on the DSH MCP entry (rerun install.ps1)";
  }
  return "";
}
export const DEFAULT_MODEL = process.env.IMAGEGEN_DEFAULT_MODEL || "gpt-image-2.6";

/**
 * 单次上游调用超时。图生图实测 2 到 6 分钟一张，别调小。
 * 环境变量写错时回落到默认值，否则 NaN 会让 AbortController 立刻触发。
 */
export const TIMEOUT_MS = (() => {
  const parsed = Number(process.env.IMAGEGEN_TIMEOUT_MS);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 600_000;
})();

/** 默认落盘根目录：项目根目录下的 output/。任务可用 output 指到别处。 */
export const OUTPUT_ROOT = resolve(process.env.IMAGEGEN_OUTPUT_DIR || join(PROJECT_ROOT, "output"));

/**
 * 网关类错误（502 / 503 / 504 / 524）的重试次数与退避基数。
 *
 * 524 是反向代理的源站超时，属瞬时过载，重试往往就好了；
 * 但图生图本身要 2 到 6 分钟，重试次数不能大，否则一次调用拖太久。
 */
export const MAX_RETRIES = (() => {
  const parsed = Number(process.env.IMAGEGEN_MAX_RETRIES);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : 2;
})();
export const RETRY_BASE_MS = 5_000;

/** 一次工具调用里最多几个任务。 */
export const MAX_JOBS = 8;

/** 单次调用的默认并发数。 */
export const DEFAULT_CONCURRENCY = 3;
/** 单次调用的并发上限。 */
export const MAX_CONCURRENCY = 6;

/**
 * 整个 MCP 进程同时在途的上游请求上限。
 *
 * 单次调用各自的并发限制加起来会失控：两个 agent 各发 3 个任务就是 6 路。
 * 用进程级闸门把总量压住，这样「N 个 agent 各调 1 次」与「1 个 agent 调 1 次带 N 组任务」
 * 对上游的压力完全一致，两种用法可以互换。
 *
 * 实测（2026-10-18，真上游）：
 *   文生图 6 路 / 8 路 / 12 路 全部成功，墙钟 60 至 99 秒。
 *   图生图 8 路 全部成功，墙钟 76 至 97 秒。
 * 也就是说 12 路仍未触顶。默认取 4 是保守值，不是实测边界，可按机器与网络上调。
 */
export const MAX_GLOBAL_CONCURRENCY = (() => {
  const parsed = Number(process.env.IMAGEGEN_MAX_CONCURRENCY);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 4;
})();

/** chatgpt2api 单张参考图硬上限 50MB，base64 后约 1/3 膨胀，这里按原始字节卡 30MB。 */
export const MAX_REFERENCE_BYTES = 30 * 1024 * 1024;

/**
 * 上游图片模型白名单。四个名字在上游都落到 auto 路由，属别名。
 * 2026-11-06 起对齐 chatgpt2api 的 Images 2.6 命名（utils/helper.py WEB_IMAGE_MODELS）。
 * 服务端仍接受 2.5 老名字（LEGACY 别名，校验放行），但不再对外暴露。
 */
export const IMAGE_MODELS = ["gpt-image-2", "gpt-image-2.6", "gpt-image-2.6-flare", "gpt-image-2.6-sunburst"];

/**
 * animated=true 时追加到提示词末尾的硬约束。
 * 实测（2026-11-06，Images 2.6 / free 账号）：上游对这句话服从，
 * 提示词里点明的帧数会兑现（8/10/12/16 帧四组全部验证）。
 */
export const ANIMATED_DIRECTIVE =
  "输出必须是多帧动画 GIF 文件（animated GIF），循环播放，不能是静态图片。若未指定帧数，8-16 帧。";

/**
 * 精确像素白名单。
 *
 * 服务端只把像素换算成 aspect_ratio 枚举，不会真按这个分辨率出图，
 * 所以像素的唯一作用是「替用户点名一个形状」。正常横竖版应当用 ratio。
 * 非方形保留在名单里只为满足点名像素的请求，不必期待精确到像素。
 */
export const IMAGE_SIZES = [
  "auto",
  "1024x1024",
  "2048x2048",
  "3840x3840",
  "1024x1536",
  "1536x1024",
  "1024x1365",
  "1365x1024",
  "1088x1920",
  "1920x1088",
  "2560x1440",
  "1440x2560",
  "3840x2160",
  "2160x3840",
];

export const RESOLUTIONS = ["1k", "2k", "4k"];
export const RATIOS = ["1:1", "16:9", "9:16", "4:3", "3:4", "3:2", "2:3"];

export const SQUARE_SIZES = { "1k": "1024x1024", "2k": "2048x2048", "4k": "3840x3840" };

export const IMAGE_MIME_BY_EXT = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".bmp": "image/bmp",
};
