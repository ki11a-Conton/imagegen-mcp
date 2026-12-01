// 画幅：把 (size | resolution + ratio) 归一成 { size, ratio, note }。
//
// 两者都只是「要什么形状」，最终像素由上游决定：
// chatgpt2api 会把比例换算成 image_generation_settings.aspect_ratio 下发，
// 比例缺失时上游自行选择画幅（实测请求 1:1 却回 1672x941），所以必须显式给。

import { ANIMATED_DIRECTIVE, SQUARE_SIZES } from "./config.mjs";

const isSquare = (value) => /^(\d+)x\1$/i.test(String(value ?? ""));

const level = (value) =>
  String(value ?? "")
    .trim()
    .toLowerCase();

export function resolveSize({ size, resolution, ratio, animated = false } = {}) {
  // 动画 GIF 的尺寸与帧率都由上游决定，像素和比例都无意义。
  if (animated) {
    return {
      size: "",
      ratio: "",
      note: "动画 GIF 由上游决定尺寸（实测约 300~440px），size/resolution/ratio 已忽略。",
    };
  }

  // 显式像素优先：只有用户点名像素时才会走到这里。
  const explicit = String(size ?? "").trim();
  if (explicit && explicit.toLowerCase() !== "auto") {
    return {
      size: explicit,
      ratio: "",
      note: isSquare(explicit)
        ? ""
        : `显式尺寸 ${explicit} 非方形：服务端只取它的比例，实际像素由上游决定；要精确构图建议用 ratio。`,
    };
  }

  const wanted = String(ratio ?? "").trim();
  const resolution_ = level(resolution);

  // 方形：resolution 决定像素；不给 resolution 也不给像素，仍要声明 1:1，否则上游随机选画幅。
  if (!wanted || wanted === "1:1") {
    if (resolution_ && !SQUARE_SIZES[resolution_]) {
      return { size: "", ratio: "1:1", note: `未知 resolution=${resolution}，已按 1:1 出图。` };
    }
    return { size: resolution_ ? SQUARE_SIZES[resolution_] : "", ratio: "1:1", note: "" };
  }

  // 非方形：只声明比例，像素交给上游。
  return {
    size: "",
    ratio: wanted,
    note: resolution_ ? `${wanted} 由服务端按比例出图，${resolution_} 只对方形生效，已忽略。` : "",
  };
}

export function withAnimated(prompt, animated) {
  return animated ? `${prompt}\n\n${ANIMATED_DIRECTIVE}` : prompt;
}
