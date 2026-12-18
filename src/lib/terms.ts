// English names for palaces, stars, brightness and transformations.
// Plain English first, Chinese characters second, everywhere in the UI.

export const PALACE_EN: Record<string, { en: string; zh: string; area: string }> = {
  命宫: { en: "Life", zh: "命宮", area: "temperament and default settings" },
  兄弟: { en: "Siblings", zh: "兄弟宮", area: "siblings and close peers" },
  兄弟宫: { en: "Siblings", zh: "兄弟宮", area: "siblings and close peers" },
  夫妻: { en: "Spouse", zh: "夫妻宮", area: "partner and marriage pattern" },
  夫妻宫: { en: "Spouse", zh: "夫妻宮", area: "partner and marriage pattern" },
  子女: { en: "Children", zh: "子女宮", area: "children and what you create" },
  子女宫: { en: "Children", zh: "子女宮", area: "children and what you create" },
  财帛: { en: "Wealth", zh: "財帛宮", area: "money coming in and going out" },
  财帛宫: { en: "Wealth", zh: "財帛宮", area: "money coming in and going out" },
  疾厄: { en: "Health", zh: "疾厄宮", area: "body, stress and recovery" },
  疾厄宫: { en: "Health", zh: "疾厄宮", area: "body, stress and recovery" },
  迁移: { en: "Travel", zh: "遷移宮", area: "life away from home, public face" },
  迁移宫: { en: "Travel", zh: "遷移宮", area: "life away from home, public face" },
  交友: { en: "Friends", zh: "交友宮", area: "friends, teams and subordinates" },
  交友宫: { en: "Friends", zh: "交友宮", area: "friends, teams and subordinates" },
  仆役: { en: "Friends", zh: "交友宮", area: "friends, teams and subordinates" },
  官禄: { en: "Career", zh: "官祿宮", area: "work and standing" },
  官禄宫: { en: "Career", zh: "官祿宮", area: "work and standing" },
  田宅: { en: "Property", zh: "田宅宮", area: "home and assets" },
  田宅宫: { en: "Property", zh: "田宅宮", area: "home and assets" },
  福德: { en: "Fortune", zh: "福德宮", area: "inner life, rest and appetite" },
  福德宫: { en: "Fortune", zh: "福德宮", area: "inner life, rest and appetite" },
  父母: { en: "Parents", zh: "父母宮", area: "parents and authority" },
  父母宫: { en: "Parents", zh: "父母宮", area: "parents and authority" },
};

export const STAR_EN: Record<string, string> = {
  紫微: "Zi Wei", 天机: "Tian Ji", 太阳: "Tai Yang", 武曲: "Wu Qu", 天同: "Tian Tong",
  廉贞: "Lian Zhen", 天府: "Tian Fu", 太阴: "Tai Yin", 贪狼: "Tan Lang", 巨门: "Ju Men",
  天相: "Tian Xiang", 天梁: "Tian Liang", 七杀: "Qi Sha", 破军: "Po Jun",
  左辅: "Zuo Fu", 右弼: "You Bi", 文昌: "Wen Chang", 文曲: "Wen Qu", 天魁: "Tian Kui",
  天钺: "Tian Yue", 禄存: "Lu Cun", 天马: "Tian Ma", 擎羊: "Qing Yang", 陀罗: "Tuo Luo",
  火星: "Huo Xing", 铃星: "Ling Xing", 地空: "Di Kong", 地劫: "Di Jie", 红鸾: "Hong Luan",
  天喜: "Tian Xi", 天姚: "Tian Yao", 咸池: "Xian Chi", 孤辰: "Gu Chen", 寡宿: "Gua Su",
  天刑: "Tian Xing", 天哭: "Tian Ku", 天虚: "Tian Xu", 华盖: "Hua Gai", 龙池: "Long Chi",
  凤阁: "Feng Ge", 三台: "San Tai", 八座: "Ba Zuo", 恩光: "En Guang", 天贵: "Tian Gui",
  天官: "Tian Guan", 天福: "Tian Fu (fortune)", 天才: "Tian Cai", 天寿: "Tian Shou",
  天巫: "Tian Wu", 天月: "Tian Yue (illness)", 天伤: "Tian Shang", 天使: "Tian Shi",
  天德: "Tian De", 月德: "Yue De", 龙德: "Long De", 解神: "Jie Shen", 年解: "Nian Jie",
  台辅: "Tai Fu", 封诰: "Feng Gao", 破碎: "Po Sui", 大耗: "Da Hao", 劫煞: "Jie Sha",
  阴煞: "Yin Sha", 蜚廉: "Fei Lian", 旬空: "Xun Kong", 截空: "Jie Kong", 副截: "Fu Jie",
  副旬: "Fu Xun", 天空: "Tian Kong", 天厨: "Tian Chu",
};

export const BRIGHTNESS_EN: Record<string, string> = {
  庙: "Temple", 旺: "Prosperous", 得: "Favoured", 利: "Beneficial",
  平: "Level", 不: "Weak", 闲: "Idle", 陷: "Fallen", 地: "Grounded",
};

export const SIHUA_EN: Record<string, { en: string; zh: string; meaning: string }> = {
  禄: { en: "Hua Lu", zh: "化祿", meaning: "flow and appetite" },
  权: { en: "Hua Quan", zh: "化權", meaning: "control and force" },
  科: { en: "Hua Ke", zh: "化科", meaning: "reputation and clarity" },
  忌: { en: "Hua Ji", zh: "化忌", meaning: "friction and fixation" },
};

export const BRANCH_ZH = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
export const STEM_ZH = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];

export function palaceEn(name: string) {
  return PALACE_EN[name] ?? { en: name, zh: name, area: "" };
}
export function starEn(name: string) {
  return STAR_EN[name] ?? name;
}

const STAR_ZH_TRAD: Record<string, string> = {
  天机: "天機", 太阳: "太陽", 廉贞: "廉貞", 太阴: "太陰", 贪狼: "貪狼", 巨门: "巨門",
  天梁: "天樑", 七杀: "七殺", 破军: "破軍", 左辅: "左輔", 文昌: "文昌", 天钺: "天鉞",
  禄存: "祿存", 天马: "天馬", 擎羊: "擎羊", 陀罗: "陀羅", 铃星: "鈴星", 红鸾: "紅鸞",
  天喜: "天喜", 咸池: "咸池", 孤辰: "孤辰", 华盖: "華蓋", 龙池: "龍池", 凤阁: "鳳閣",
  台辅: "台輔", 封诰: "封誥", 阴煞: "陰煞", 旬空: "旬空", 截空: "截空", 天厨: "天廚",
};
export function starZh(name: string) { return STAR_ZH_TRAD[name] ?? name; }
