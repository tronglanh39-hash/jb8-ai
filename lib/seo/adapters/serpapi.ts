/**
 * JB8.ai — SerpApi 适配器（接口桩，一期不接）。
 *
 * 依据：实施细化方案 §5。付费源，一期不接；Google 2025-12 起诉案须法务复核。
 * 只实现统一任务模型签名，内部直接返回 { status: 'not_connected' }，
 * 不填凭证、不发请求。界面显示“未接入（付费源，一期不接）”。
 */
import type { SeoAdapter } from "../types";
import { notConnectedResult } from "./index";

export const serpapiAdapter: SeoAdapter = async () => {
  return notConnectedResult("未接入：SerpApi 为付费源，一期不接");
};
