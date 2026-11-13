import type { QRCodeMaskPattern } from 'qrcode';

import { create } from 'qrcode';

/**
 * 二维码：由 qrcode 库编码（按内容自动分段，选择最小的版本与扣分最少的掩码，字节按 UTF-8），
 * 这里只把结果转换为模块矩阵，并画成 SVG 路径。两个前端版本都用这份结果，画出来的码一致。
 */

/** 纠错等级：L 约 7%、M 约 15%、Q 约 25%、H 约 30% 的码字可以恢复 */
export type QrErrorLevel = 'H' | 'L' | 'M' | 'Q';

/** 编码结果：边长（模块数，不含静区）与模块矩阵 modules[行][列]（true 为深色） */
export interface QrCode {
  mask: number;
  modules: boolean[][];
  size: number;
  version: number;
}

/** 二维码两侧的静区宽度（模块数），规范要求至少 4 个模块 */
export const QR_QUIET_ZONE = 4;

/** 内容为空或超出二维码的容量 */
export class QrCodeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'QrCodeError';
  }
}

/**
 * 编码为模块矩阵
 *
 * @param text 内容
 * @param level 纠错等级，默认 M
 * @param mask 指定掩码（0 ~ 7）；不指定时按扣分规则选择
 * @throws QrCodeError 内容为空或超出版本 40 的容量
 */
export function encodeQrCode(
  text: string,
  level: QrErrorLevel = 'M',
  mask?: QRCodeMaskPattern,
): QrCode {
  if (!text) {
    throw new QrCodeError('二维码内容为空');
  }
  let encoded: ReturnType<typeof create>;
  try {
    encoded = create(text, { errorCorrectionLevel: level, maskPattern: mask });
  } catch {
    const length = new TextEncoder().encode(text).length;
    throw new QrCodeError(`二维码内容过长：${length} 字节`);
  }
  const { data, size } = encoded.modules;
  const modules = Array.from({ length: size }, (_, row) =>
    Array.from({ length: size }, (_, col) => data[row * size + col] === 1),
  );
  return {
    mask: encoded.maskPattern ?? 0,
    modules,
    size,
    version: encoded.version,
  };
}

/**
 * SVG 路径：每个深色模块一个 1×1 的方块（坐标已含静区）
 *
 * @param quietZone 四周静区的模块数
 */
export function qrCodePath(code: QrCode, quietZone: number = QR_QUIET_ZONE) {
  const parts: string[] = [];
  code.modules.forEach((row, y) => {
    row.forEach((dark, x) => {
      if (dark) {
        parts.push(`M${x + quietZone} ${y + quietZone}h1v1h-1z`);
      }
    });
  });
  return parts.join('');
}
