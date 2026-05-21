/**
 * 图片换衣功能 - 提示词模板
 */

export interface BuildClothingSwapOptions {
  aspectRatio: string
  resolution: string
  userPrompt?: string
}

/**
 * 构建换衣提示词
 */
export function buildClothingSwapPrompt(options: BuildClothingSwapOptions): string {
  const { userPrompt, aspectRatio, resolution } = options

  return `
${userPrompt || ''}

你是专业电商服装AI换装师，严格遵循参考图生成。

【输入说明】
图1 = 目标服装（款式、纹理、颜色、印花、波点必须1:1还原）
图2 = 目标场景背景（保留所有细节、光照、氛围）
图3 = 模特（脸型、身材、姿态、五官完全保留）

【要求】
1. 模特身材、姿态、表情与图3完全一致
2. 服装版型、面料纹理、颜色、印花、图案与图1完全一致
3. 场景背景、光照、氛围与图2完全一致
4. 专业电商主图质感，高清写实
5. 全身图，无水印
6. correct human anatomy, proportional limbs, natural foot anatomy
7. lighting matches the background environment, natural shadows cast on the ground

重要：输出图片必须严格按照 ${aspectRatio} 宽高比，分辨率 ${resolution}。
`.trim()
}

/**
 * 负面提示词（用于支持负面提示词的模型）
 */
export const NEGATIVE_PROMPT = '变形、断手、面部崩坏、模糊、水印、文字、多余物体、低分辨率、畸形、颜色失真、六指、肢体残缺'
