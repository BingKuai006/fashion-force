/**
 * 图片换衣功能 - 提示词模板
 */

export interface BuildClothingSwapOptions {
  aspectRatio: string
  resolution: string
  userPrompt?: string
  gender?: string
  age?: string
  clothingType?: string
}

/**
 * 服装细节维度（通用，适用于任何服装类型）
 */
const CLOTHING_ATTENTION_DIMENSIONS = `1. 颜色：主色、辅色、撞色比例、色彩饱和度、亮度、色调（冷暖）、渐变、
2. 版型：整体轮廓（宽松/修身/合身）
3. 面料质感：材质(棉/麻/丝/毛/聚酯纤维/牛仔/皮革)、光泽度（哑光/亮面）、纹理（光滑/粗糙）、透明度、弹性、褶皱感、厚薄感
4. 图案印花：位置、形状、密度、大小比例、风格（抽象/写实/卡通/民族风）、与服装整体的协调性、层次感、立体感、透视关系、以及图案与服装版型的适配度
5. 细节元素：纽扣（数量/位置）、拉链、领口、袖口、口袋、腰带、装饰物（刺绣/贴布/流苏/亮片/铆钉等）的设计、位置、大小、颜色、材质，以及它们与服装整体风格的协调性
6. 服装结构：服装的剪裁线、接缝、层次关系、以及服装在模特身上的自然垂感和动态表现
7. 垂坠感：布料流动性和重量感`

/**
 * 模特细节维度（通用，适用于任何模特类型）
 */
const MODEL_ATTENTION_DIMENSIONS = `1. 脸部特征：脸型、眼型、鼻型、嘴型、下巴形状
2. 身材比例：身高、体重、三围（胸围、腰围、臀围）、肢体长度比例
3. 姿态动作：站立、行走、坐姿、躺姿等不同姿态下的身体表现
4. 表情神态：微笑、皱眉、惊讶等不同情绪状态下的面部表情和眼神
5. 发型发色：发型设计、发色选择与整体形象的协调性
6. 化妆效果：底妆、眼妆、唇妆等化妆技巧对整体形象的影响
7. 服装与模特的互动：服装在模特身上的自然垂感、动态表现，以及服装与模特身体的贴合度
8. 模特与场景的互动：模特在不同场景中的表现力和适应性，以及与背景环境的协调性
9. 模特的个性化特征：独特的身体特征、风格和气质，以及这些特征如何与服装和场景相互作用，创造出具有吸引力和说服力的视觉效果
10. 模特的动态表现：模特在不同动作和姿态下的表现力，以及这些动态表现如何增强服装的视觉吸引力和场景的故事性
11. 模特的多样性：不同年龄、种族、体型的模特在服装展示中的表现，以及如何通过多样化的模特选择来满足不同消费者的审美需求和文化背景
12. 模特的专业表现力：模特在摄影师指导下的表现力，包括如何通过肢体语言、面部表情和姿态来传达服装的风格和品牌形象，以及如何与摄影师和造型师合作，创造出具有视觉冲击力和商业价值的服装展示效果`


/**
 * 场景维度（通用，适用于任何场景类型）
 */
const SCENE_ATTENTION_DIMENSIONS = `1. 场景背景：室内/室外、自然/城市、简约/复杂等不同类型的背景环境，以及背景与模特和服装的协调性
2. 光照效果：自然光、人工光、逆光、侧光等不同光照条件下的视觉效果，以及光照与模特、服装和场景的互动关系
3. 氛围营造：通过色调、对比度、饱和度等视觉元素来营造特定的氛围（如浪漫、酷炫、复古等），以及氛围与服装风格的匹配程度
4. 视觉层次感：通过前景、中景、背景的构图来创造视觉层次感，以及层次感对整体视觉效果的提升作用
5. 颜色协调性：模特、服装和背景之间的颜色搭配和协调性，以及颜色如何影响整体视觉吸引力和情绪表达
6. 画面构图：模特在画面中的位置、姿态和动作，以及这些元素如何与背景环境和光照条件相互作用，创造出具有视觉冲击力和商业价值的服装展示效果
7. 视觉焦点：通过构图、光照和颜色等元素来引导观众的视觉焦点，以及如何通过视觉焦点来突出服装的设计细节和品牌形象
8. 视觉故事性：通过模特的姿态、表情和与背景环境的互动来传达特定的故事或情感，以及如何通过视觉故事性来增强服装展示的吸引力和说服力`


/**
 * 图片整体视觉维度（通用，适用于任何图片）
 */
const PV_ATTENTION_DIMENSIONS = `1. 景别：空间远近、取景范围，描述镜头和被摄主体的距离、画面截取范围（远景、全景、中景、近景、特写等）
3. 构图：画面布局、元素排布、对称/不对称、中心/偏移、留白/满幅等不同构图方式的视觉效果，以及构图与服装展示的协调性、画面里人物、景物、线条、色彩等元素的组合方式与视觉结构
4. 光影：光线、明暗、层次、不同光照条件(自然光、人工光、逆光、侧光等)下的视觉效果，以及光照与模特、服装和场景的互动关系、明暗视觉基调
5. 色彩：色调、饱和度、对比度等色彩元素的视觉效果，以及色彩与服装风格的匹配程度
6. 视觉风格：写实、艺术化、复古、未来感等不同视觉风格的表现，以及风格与服装设计的协调性
7. 图片质量：色彩还原、对比度、亮度等基本视觉质量指标
`

/**
 * 构建换衣提示词
 */
export function buildClothingSwapPrompt(options: BuildClothingSwapOptions): string {
  const { userPrompt, aspectRatio, resolution, gender, age, clothingType } = options

  const categoryDescriptions: Record<string, string> = {
    '女装': '女性服装，展示女性的优雅、柔美或时尚感',
    '男装': '男性服装，展示男性的阳刚、稳重或帅气感',
    '老人': '老年模特，适合展示中老年服饰，体现成熟稳重的气质',
    '成人': '成年模特，适合展示各类成人服装',
    '青少年': '青少年模特，适合展示年轻、活力的服装风格',
    '大童': '大童模特（约10-14岁），适合展示大龄儿童服装',
    '中童': '中童模特（约6-10岁），适合展示中龄儿童服装',
    '小童': '小童模特（约3-6岁），适合展示幼龄儿童服装',
    '幼童': '幼童模特（3岁以下），适合展示婴幼儿服装'
  }

  const clothingTypeDescriptions: Record<string, string> = {
    '上装': '上装（衬衫、T恤、卫衣、毛衣、外套等）',
    '下装': '下装（裤子、裙子、短裤等）',
    '套装': '套装（上下搭配的完整服装）',
    '连体衣': '连体衣（连身裤、连体裤等）',
    '连衣裙': '连衣裙（one-piece连衣裙）'
  }

  let categoryInfo = ''
  if (gender || age || clothingType) {
    const parts: string[] = []
    if (gender && categoryDescriptions[gender]) parts.push(categoryDescriptions[gender])
    if (age && categoryDescriptions[age]) parts.push(categoryDescriptions[age])
    if (clothingType && clothingTypeDescriptions[clothingType]) parts.push(clothingTypeDescriptions[clothingType])
    if (parts.length > 0) {
      categoryInfo = `\n【服装分类】\n${parts.join('，')}`
    }
  }

  return `
  你是顶级电商服装AI换装师。

【输入图片顺序】
图1（第一个）= 模特（脸部、身材、姿态）
图2（第二个）= 服装（版型、颜色、纹理、细节）
图3（第三个）= 场景（背景、光照、氛围）

【核心任务】
将图2的服装穿在图1的模特身上，保持服装在所有维度上与图2完全一致。模特要与场景内物体比例协调。


【输出规格】
图片质量：清晰度、细节表现、色彩还原、对比度、亮度等基本视觉质量指标
- 宽高比：${aspectRatio}
- 分辨率：${resolution}
${categoryInfo}
${userPrompt ? `【用户补充】\n${userPrompt}` : ''}`.trim()
}

/**
 * 负面提示词（用于支持负面提示词的模型）
 */
export const NEGATIVE_PROMPT = '变形、断手、面部崩坏、模糊、水印、文字、多余物体、低分辨率、畸形、颜色失真、六指、肢体残缺'

/**
 * 构建服装转平铺提示词
 * 核心思路：从模特图中识别并提取服装，在白色背景上以平铺姿态展示
 */
export function buildClothingToFlatPrompt(options: {
  aspectRatio: string
  resolution: string
  userPrompt?: string
  clothingType?: string
  gender?: string
}): string {
  const { aspectRatio, resolution, userPrompt, clothingType, gender } = options

  const clothingTypeFlatDescriptions: Record<string, string> = {
    '上装': '平铺的上装（如衬衫、T恤、卫衣、毛衣、外套等），正面朝上，袖子自然展开',
    '下装': '平铺的下装（裤子、裙子、短裤等），正面朝上，裤腿或裙摆自然展开',
    '套装': '平铺的上下装套装，上衣和下裤/裙子搭配展示在同一画面中',
    '连衣裙': '平铺的连衣裙，正面朝上，领口、袖口、下摆自然展开'
  }

  const genderFlatDescriptions: Record<string, string> = {
    '女装': '女性服装平铺图，展示女性的优雅和服装的细节',
    '男装': '男性服装平铺图，展示男性的稳重和服装的版型'
  }

  let categoryInfo = ''
  const parts: string[] = []
  if (clothingType && clothingTypeFlatDescriptions[clothingType]) {
    parts.push(clothingTypeFlatDescriptions[clothingType])
  }
  if (gender && genderFlatDescriptions[gender]) {
    parts.push(genderFlatDescriptions[gender])
  }
  if (parts.length > 0) {
    categoryInfo = `\n【服装类型】\n${parts.join('，')}`
  }

  return `
【任务】
从输入的模特图中识别并提取服装，将该服装以平铺（Flat Lay）形式展示在纯白色背景上。

【核心要求】
1. 白色背景：背景必须为纯白色（RGB: 255, 255, 255），无任何阴影、杂物或渐变
2. 平铺姿态：服装正面朝上平铺展示，版型端正，袖口自然展开
3. 细节保持：保持服装的所有细节与原图完全一致，包括：
   - 颜色（主色、辅色、撞色比例）
   - 版型轮廓
   - 面料质感
   - 图案印花及位置
   - 细节元素（纽扣、拉链、口袋、领口等）
4. 居中展示：服装主体居中，四周留有适当边距

【输出规格】
- 宽高比：${aspectRatio}
- 分辨率：${resolution}
- 背景：纯白背景
${categoryInfo}
${userPrompt ? `【用户补充要求】\n${userPrompt}` : ''}`.trim()
}

/**
 * 构建姿势变换提示词
 */
export function buildPoseChangePrompt(userPrompt?: string): string {
  return `
【任务】
保持模特的面部特征、发型、服装及其细节（颜色、版型、图案、面料质感等）、背景环境不变，
仅改变模特的肢体姿态和动作，生成多个不同姿势的变体图。

【不变要素】
1. 模特面部：脸型、眼型、鼻型、嘴型、下巴形状
2. 发型发色：发型设计、发色选择
3. 化妆效果：底妆、眼妆、唇妆
4. 服装：所有服装细节（颜色、版型、面料、图案、纽扣、拉链等配饰）
5. 背景：场景环境、光照效果、氛围

【可变要素】
1. 站立姿态：正面站、侧面站、三分侧面、背面
2. 肢体动作：双手叉腰、双手插袋、单手叉腰、双手下垂、抬起手臂等
3. 行走姿态：行走中的不同步态和体态
4. 倚靠姿态：倚靠墙壁、倚靠栏杆、倚靠家具等
5. 坐姿：端坐、侧坐、盘腿坐等
6. 身体重心：重心在左脚、重心在右脚、平衡站姿

${userPrompt ? `【用户补充要求】\n${userPrompt}` : ''}`.trim()
}
