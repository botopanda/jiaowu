/* ══════════════════════════════════════════════════════════════
   模糊搜索：简体 / 繁体 / 日文汉字互通，英文、罗马字、简称也能搜到学校
   fz(文字) 把文字变成「搜索用的样子」；fzHit(搜索词, 内容) 判断搜不搜得到
   ══════════════════════════════════════════════════════════════ */
// 同一个字的不同写法：每组第一个字当标准写法
const FZ_GROUPS = ('稻稲 艺芸藝 术術 东東 学學 庆慶 应応應 义義 筑築 广広廣 岛島嶋 冈岡 滨浜濱 国國 际際 馆館舘 关関關 桥橋 业業 农農 乐楽樂 ' +
 '电電 机機 图図圖 书書 摄撮 剧劇 视視 觉覚覺 产産 经経經 济済濟 营営營 环環 传伝傳 发発發 达達 丰豊 华華 纪紀 绘絵繪 动動 读読讀 ' +
 '专専專 门門 实実實 验験驗 试試 选選 县県縣 圣聖 爱愛 贺賀 饰飾 德徳 龙竜龍 驹駒 泽沢澤 藏蔵 樱桜櫻 亚亜亞 细細 叶葉 马馬 长長 儿児兒 ' +
 '冲沖 绳縄繩 设設 计計 画畫 会會 体體 数數 声聲 历歴歷 团団團 园園 远遠 铁鉄鐵 钢鋼 镜鏡 银銀 铃鈴 阳陽 阴陰 队隊 湾灣 台臺 万萬 与與 ' +
 '两両兩 严厳嚴 临臨 为為 乡郷鄉 买買 乱亂 亿億 仪儀 众衆 优優 伦倫 伤傷 佛仏 侨僑 债債 党黨 兴興 军軍 净浄 减減 则則 创創 别別 剑剣劍 ' +
 '劝勧 务務 劳労勞 势勢 区區 医醫 协協 单単單 卖売賣 卫衛 厅庁廳 压圧壓 参參 双雙 变変變 号號 后後 员員 响響 问問 围囲圍 圆円圓 坏壊 ' +
 '块塊 坚堅 坛壇 处処 备備 复復 头頭 奋奮 奖奨 妇婦 宁寧 宝寶 审審 宪憲 宫宮 宽寛 对対對 寻尋 导導 寿壽 将將 尔爾 层層 岁歳 岭嶺 峡峽 ' +
 '币幣 师師 带帯帶 帮幇 庄荘 库庫 庙廟 废廃 开開 异異 弃棄 张張 弹弾彈 强強 归帰歸 当當 录録 径徑 忆憶 态態 总総總 恋戀 恶悪惡 惊驚 ' +
 '惯慣 戏戯戲 战戦戰 户戸 执執 扩拡擴 扫掃 护護 报報 担擔 拟擬 择択擇 挂掛 挥揮 损損 换換 据拠據 收収 敌敵 断斷 无無 旧舊 时時 显顕顯 ' +
 '晓暁 暂暫 杀殺 杂雑雜 权権權 条條 来來 杨楊 极極 构構 枪槍 标標 样様 树樹 梦夢 检検檢 楼樓 欢歓 欧歐 残殘 毕畢 气気氣 汉漢 污汚 决決 ' +
 '沟溝 浅淺 测測 浓濃 涉渉 温溫 满満滿 灭滅 灯燈 灵霊靈 热熱 烟煙 牵牽 状狀 犹猶 独獨 狭狹 献獻 现現 畅暢 疗療 监監 盖蓋 盐塩鹽 盘盤 ' +
 '矿鉱 码碼 础礎 礼禮 离離 种種 称稱 积積 稳穏 穷窮 竞競 笔筆 简簡 类類 粮糧 红紅 级級 纯純 纲綱 纳納 纸紙 线線 练練 组組 织織 终終 ' +
 '结結 给給 络絡 统統 继継繼 绩績 续続續 维維 综総綜 绿緑綠 编編 缘縁 网網 罗羅 职職 联聯 肃粛 胜勝 脑脳腦 腾騰 舍舎 舰艦 节節 苏蘇 ' +
 '范範 荣栄榮 药薬藥 获獲 萨薩 蓝藍 虑慮 补補 见見 观観觀 规規 览覧 触觸 订訂 认認 让譲 训訓 议議 讯訊 记記 讲講 论論 访訪 证証證 评評 ' +
 '识識 诉訴 词詞 译訳譯 诗詩 诚誠 话話 询詢 该該 详詳 语語 误誤 说説 请請 诸諸 课課 谁誰 调調 谈談 谋謀 谢謝 谱譜 贝貝 负負 贡貢 财財 ' +
 '责責 质質 贩販 贫貧 购購 贯貫 贸貿 费費 资資 赏賞 赛賽 赞賛 趋趨 跃躍 践踐 车車 轨軌 转転轉 轮輪 软軟 轻軽輕 载載 较較 辅輔 辈輩 辑輯 ' +
 '输輸 辩弁 边辺邊 过過 运運 还還 进進 连連 适適 递逓 遗遺 邮郵 邻隣 郑鄭 释釈 里裏 针針 钟鐘 铭銘 销銷 锋鋒 错錯 锻鍛 镇鎮 闭閉 间間 ' +
 '闻聞 阁閣 阅閲 阶階 陆陸 陈陳 险険 隐隠 难難 雾霧 韩韓 页頁 项項 顺順 须須 顾顧 预預 领領 频頻 题題 颜顔 风風 飞飛 鱼魚 鲜鮮 鸟鳥 ' +
 '鸣鳴 鹤鶴 齐斉齊 齿歯齒 龄齢 写寫 泪涙 渐漸 览覽 禅禪 恒恆 研硏 将').split(' ');
const FZ_MAP = {};
FZ_GROUPS.forEach(g => { const cs = [...g]; cs.forEach(c => FZ_MAP[c] = cs[0]); });

// 学校的别名：日文正式名 | 中文 | 英文 | 罗马字 | 简称
const FZ_ALIASES = [
 '早稲田大学|早稻田大学|早大|waseda|waseda university',
 '慶應義塾大学|庆应义塾大学|庆应大学|庆应|慶応|keio|keio university',
 '東京大学|东京大学|东大|todai|university of tokyo|tokyo university',
 '京都大学|京大|kyodai|kyoto university',
 '一橋大学|一桥大学|一桥|hitotsubashi',
 '東京藝術大学|东京艺术大学|东艺|东京艺大|藝大|geidai|tokyo geidai|tokyo university of the arts',
 '武蔵野美術大学|武藏野美术大学|武美|武藏美|musabi|musashino art university',
 '多摩美術大学|多摩美术大学|多摩美|tamabi|tama art university',
 '女子美術大学|女子美术大学|女子美|joshibi',
 '東京造形大学|东京造形大学|造形大|zokei|tokyo zokei',
 '日本大学|日大|nihon university|nichidai',
 '日本大学芸術学部|日艺|日藝|nichigei',
 '東京工芸大学|东京工艺大学|东工艺|工艺大|kougei|t-kougei|tokyo polytechnic',
 '京都精華大学|京都精华大学|精华|seika|kyoto seika',
 '京都芸術大学|京都艺术大学|京艺|瓜生山|kua|kyoto university of the arts|kyoto university of art and design',
 '京都市立芸術大学|京都市立艺术大学|京都市艺|kcua',
 '大阪芸術大学|大阪艺术大学|大艺|osaka geidai|osaka university of arts',
 '神戸芸術工科大学|神户艺术工科大学|神户艺工|kobe design university|kdu',
 '成安造形大学|成安|seian',
 '名古屋芸術大学|名古屋艺术大学|名艺|nua',
 '東北芸術工科大学|东北艺术工科大学|东北艺工|tuad',
 '金沢美術工芸大学|金泽美术工艺大学|金美|kanabi',
 '愛知県立芸術大学|爱知县立艺术大学|爱知艺大|aichi geidai',
 '沖縄県立芸術大学|冲绳县立艺术大学|okigei',
 '文化学園大学|文化学园大学|文化服装|文化|bunka',
 '杉野服飾大学|杉野服饰大学|杉野|sugino',
 'デジタルハリウッド大学|数字好莱坞大学|数字好莱坞|dhw|digital hollywood',
 '宝塚大学|宝冢大学|takarazuka',
 '尚美学園大学|尚美学园|shobi',
 '城西国際大学|城西国际大学|josai international|jiu',
 '上智大学|sophia|sophia university',
 '立教大学|rikkyo',
 '明治大学|meiji|meiji university',
 '青山学院大学|青学|aoyama gakuin|aogaku',
 '中央大学|chuo|chuo university',
 '法政大学|hosei',
 '東京理科大学|东京理科大学|理科大|tus|tokyo university of science',
 '東京科学大学|东京科学大学|东工大|東京工業大学|东京工业大学|tokyo tech|science tokyo',
 '筑波大学|tsukuba',
 '大阪大学|阪大|handai|osaka university',
 '名古屋大学|名大|nagoya university',
 '東北大学|东北大学|tohoku',
 '九州大学|九大|kyushu university',
 '北海道大学|北大|hokkaido university',
 '神戸大学|神户大学|kobe university',
 '横浜国立大学|横滨国立大学|横国|ynu|yokohama national',
 '千葉大学|千叶大学|chiba university',
 'お茶の水女子大学|御茶水女子大学|御茶水|ochanomizu|ochadai',
 '東京外国語大学|东京外国语大学|东外大|tufs',
 '国際基督教大学|国际基督教大学|icu',
 '東京都立大学|东京都立大学|都立大|tmu',
 '大阪公立大学|omu|osaka metropolitan',
 '立命館大学|立命馆大学|立命馆|ritsumeikan',
 '同志社大学|doshisha',
 '関西大学|关西大学|关大|kandai|kansai university',
 '関西学院大学|关西学院大学|关学|kwansei|kangaku',
 '東洋大学|东洋大学|toyo university',
 '駒澤大学|驹泽大学|komazawa',
 '専修大学|专修大学|senshu',
 '帝京大学|teikyo',
 '国士舘大学|国士馆大学|kokushikan',
 '拓殖大学|takushoku',
 '桜美林大学|樱美林大学|樱美林|obirin|j. f. oberlin',
 '東海大学|东海大学|tokai',
 '近畿大学|近大|kindai',
 '龍谷大学|龙谷大学|ryukoku',
 '武蔵野大学|武藏野大学|musashino university',
 '東京音楽大学|东京音乐大学|tokyo college of music',
 '国立音楽大学|国立音乐大学|kunitachi',
 '洗足学園音楽大学|洗足|senzoku',
 '昭和音楽大学|昭和音乐大学|showa',
 '武蔵野音楽大学|武藏野音乐大学|musashino academia musicae',
 '桐朋学園大学|桐朋|toho gakuen',
].map(s => s.split('|'));

// 变成搜索用的样子：全角半角统一、小写、去空格和符号、片假名变平假名、各种写法的汉字统一
function fz(s){
  s = String(s ?? '').normalize('NFKC').toLowerCase().replace(/[\s・·\/,，、。.()（）\-ー－_「」『』【】]/g, '');
  let out = '';
  for (const ch of s) {
    const c = ch.charCodeAt(0);
    const h = (c >= 0x30a1 && c <= 0x30f6) ? String.fromCharCode(c - 0x60) : ch;   // カ → か
    out += FZ_MAP[h] || h;
  }
  return out;
}
const FZ_ALIAS_N = FZ_ALIASES.map(a => ({key: fz(a[0]), all: a.map(fz)}));
// 一所学校的全部别名（按学校名对上内置名单）
function fzAliases(school){
  const n = fz(school);
  return FZ_ALIAS_N.filter(a => n.includes(a.key)).flatMap(a => a.all).join(' ');
}
// 搜索词按空格分开，每个词都要搜得到
var fzHit = function(query, hay){
  const words = String(query || '').trim().split(/[\s　]+/).map(fz).filter(Boolean);
  return !words.length || words.every(w => hay.includes(w));
}

// 专业词中日对照：搜其中任何一个，等于搜这一组
const FZ_TERMS = [
 '动画|アニメ|animation', '漫画|マンガ|まんが|comic|manga', '电影|映画|film|cinema', '影像|映像|video|media', '摄影|写真|photo',
 '设计|デザイン|design', '美术|美術|fine art', '艺术|芸術|藝術|art', '表演|演剧|演劇|舞台|theatre|theater|drama', '舞蹈|舞踊|dance',
 '游戏|ゲーム|game', '插画|イラスト|illustration', '角色|キャラクター|character', '服装|ファッション|服飾|fashion', '建筑|建築|architecture',
 '媒体|メディア|media', '音乐|音楽|music', '视觉|ビジュアル|visual', '情报|情報|信息|information', '数字|デジタル|digital',
 '工艺|工芸|craft', '雕塑|彫刻|sculpture', '油画|油画|油絵|oil painting', '日本画|日本画', '版画|版画', '陶艺|陶芸|ceramic',
 '纺织|テキスタイル|textile', '产品|プロダクト|product', '空间|空間|space', '环境|環境|environment', '传播|コミュニケーション|communication',
 '经营|経営|商学|business|management', '经济|経済|economics', '文学|文学|literature', '社会|社会|sociology', '国际|国際|international',
 '研究生|研究生|research student', '大学院|研究科|graduate', '学部|undergraduate', '留学生|外国人|international student',
 '托福|toefl', '雅思|ielts', '留考|日本留学試験|eju', '日语能力考试|日本語能力試験|jlpt',   // 2026-12-01：院校库里要求写的是英文缩写，按中文叫法也搜得到
].map(s => s.split('|').map(fz));
// 2027-01-02 补的：搜左边任何一个叫法（要整个词一样），就按右边这几个词去找。右边写短的词根：「インテリア」能找到「インテリアデザイン」。
//   不放去掉长音后容易撞上别的字的（カラー→から、アーバン→アバンギャルド），也不放会夹在别的词中间的英文（sport→transportation、opera→cooperation）：这里的文字去掉了空格，认不出单词的头尾
const FZ_MORE = [
 // 美术、设计
 '室内设计|室内空间|室内装饰|インテリアデザイン|interior design > 室内设计|室内空间|室内装饰|室内デザイン|室内環境|室内建筑|インテリア|interior',
 '空间设计|空間デザイン|スペースデザイン|空间演出 > 空间设计|空間デザイン|スペースデザイン|空間演出|空間造形',
 '平面设计|グラフィックデザイン|graphic design > 平面设计|平面デザイン|视觉设计|グラフィック|graphic design',
 '视觉设计|视觉传达|视觉传达设计|視覚デザイン|ビジュアルデザイン|ヴィジュアルデザイン|ビジュアルコミュニケーション > 视觉设计|視覚伝達|視覚デザイン|ビジュアルデザイン|ヴィジュアルデザイン|ビジュアルコミュニケーション|ヴィジュアルコミュニケーション|visual design|visual communication',
 '产品设计|工业设计|プロダクトデザイン|インダストリアルデザイン|工業デザイン|product design|industrial design > 产品设计|工业设计|プロダクト|インダストリアル|工業デザイン|製品デザイン|product design|industrial design',
 '信息设计|情报设计|情報デザイン|インフォメーションデザイン > 信息设计|情报设计|情報デザイン|インフォメーションデザイン|information design',
 '交互|交互设计|インタラクションデザイン|interaction design > 交互|インタラクション|インタラクティブ|interaction|interactive',
 '用户体验|界面设计|ui设计|ux设计|uiデザイン|uxデザイン > 用户体验|インタフェース|インターフェイス|エクスペリエンスデザイン|ユーザエクスペリエンス|uxデザイン|uiデザイン|user experience',
 '服装设计|时装|时装设计|时尚|ファッションデザイン|アパレル|fashion design > 服装|ファッション|服飾|アパレル|fashion',
 '景观|景观设计|园林|风景园林|造園|ランドスケープデザイン|landscape > 景观|景観|ランドスケープ|造園|園林|landscape',
 '照明|照明设计|灯光|灯光设计|照明デザイン|ライティングデザイン|lighting > 照明|灯光|ライティングデザイン|lighting design',
 '家具设计|家具デザイン|ファニチャー|furniture > 家具|ファニチャー|furniture',
 '玻璃|玻璃工艺|ガラス工芸|硝子|glass > 玻璃|ガラス|硝子|glass',
 '染织|染色|纺织设计|テキスタイルデザイン|textile design > 染织|染織|染色|纺织|テキスタイル|ファイバーアート|textile',
 '漆艺|漆器|漆工|lacquer > 漆芸|漆器|漆工|漆造形|漆画',
 '金工|金属工艺|彫金|鍛金|鋳金|メタルワーク|metalwork > 金工|彫金|鍛金|鋳金|金属造形|金属工芸|メタルワーク|metalwork',
 '首饰|首饰设计|珠宝|珠宝设计|ジュエリーデザイン|アクセサリー|jewelry|jewellery > 首饰|珠宝|ジュエリー|アクセサリー|宝飾|jewel',
 '陶艺|陶瓷|陶磁|セラミック > 陶芸|陶磁|陶瓷|窯芸|セラミックデザイン|ceramic',
 '木工|木工艺|woodwork > 木工|木造形|木材工芸|woodwork',
 '油画|油彩|洋画 > 油画|油絵|油彩|洋画|oil painting',
 '绘画|ペインティング|painting > 絵画|ペインティング|painting',
 '版画|プリントメイキング|printmaking > 版画|プリントメイキング|printmaking',
 '书法|書道|calligraphy > 书法|書道|calligraphy',
 '插画|插图|イラストレーション > 插画|插图|イラスト|挿絵|illustration',
 '绘本|絵本|picture book > 絵本|picture book',
 '动画|アニメーション > 动画|アニメ|animation',
 '漫画|コミック > 漫画|マンガ|コミック|comic|manga',
 '角色设计|人物设计|角设|キャラクターデザイン|キャラデザ|character design > 角色设计|角设|キャラクター|character design',
 '概念设计|概念艺术|コンセプトアート|コンセプトデザイン|concept art > 概念设计|コンセプトアート|コンセプトデザイン|concept art',
 '游戏设计|游戏开发|ゲームデザイン|game design > 游戏|ゲーム|game',
 '特效|视觉特效|vfx|特撮 > 特效|vfx|特撮|ビジュアルエフェクト|特殊効果',
 '三维|三次元|3d|3dcg > 3d|三维|三次元|3次元',
 'cg|电脑图形|计算机图形学|コンピュータグラフィックス|computer graphics > cg|コンピュータグラフィックス|computer graphics',
 '媒体艺术|新媒体|新媒体艺术|数字媒体艺术|メディアアート|メディア芸術|media art > 媒体艺术|新媒体|メディアアート|メディア芸術|インタラクティブアート|媒体映像艺术|media art',
 '数字媒体|数码媒体|デジタルメディア|デジタルコンテンツ|digital media > 数字媒体|デジタルメディア|デジタルコンテンツ|ディジタルコンテンツ|digital media',
 '装置艺术|インスタレーション|installation > 装置艺术|インスタレーション|installation',
 '行为艺术|パフォーマンスアート|performance art > 行为艺术|パフォーマンスアート|パフォーマンス|performance',
 '当代艺术|现代美术|现代艺术|現代アート|コンテンポラリーアート|contemporary art > 当代艺术|現代美術|現代アート|現代芸術|コンテンポラリー|contemporary art',
 '策展|策展人|キュレーション|キュレーター|curation > 策展|キュレーション|キュレーター|キュレーティング|学芸員|curator|curation',
 '艺术管理|艺术经营|アートマネジメント|アートプロデュース|art management > 艺术管理|アートマネジメント|アートプロデュース|文化政策|art management',
 '美术史|艺术史|art history > 美術史|芸術史|art history',
 '艺术理论|艺术学|美学|aesthetics > 芸術学|美学|芸術理論|美術理論|aesthetics',
 '文物修复|文物保护|文保|保存修复|文化財保存|conservation > 保存修復|文化財|文物|保存科学|conservation',
 '艺术教育|美术教育|art education > 美術教育|芸術教育|造形教育|art education',
 '品牌|品牌设计|ブランディング|ブランドデザイン|branding > 品牌|ブランド|ブランディング|branding',
 '包装|包装设计|パッケージデザイン|packaging > 包装|パッケージ|packag',
 '广告|广告设计|広告デザイン|アドバタイジング|advertising > 広告|アドバタイジング|advertis',
 '字体|字体设计|タイポグラフィ|タイポグラフィー|タイプデザイン|typography > 字体|書体|タイポグラフィ|タイプデザイン|文字デザイン|typograph',
 '编辑设计|书籍设计|装帧|エディトリアルデザイン|ブックデザイン|装丁 > 编辑设计|书籍设计|エディトリアル|ブックデザイン|装丁|装幀',
 '服务设计|サービスデザイン|service design > 服务设计|サービスデザイン|service design',
 '社会设计|ソーシャルデザイン|コミュニティデザイン|social design > 社会设计|ソーシャルデザイン|コミュニティデザイン|social design',
 '通用设计|无障碍设计|ユニバーサルデザイン|インクルーシブデザイン|universal design > 通用设计|ユニバーサルデザイン|インクルーシブデザイン|universal design|inclusive design',
 '设计管理|デザインマネジメント|デザイン経営|design management > 设计管理|デザインマネジメント|デザイン経営|design management',
 '设计工程|デザイン工学|デザインエンジニアリング|design engineering > デザイン工学|デザインエンジニアリング|design engineering',
 '汽车设计|交通工具设计|カーデザイン|モビリティデザイン > 汽车设计|カーデザイン|モビリティデザイン|トランスポーテーション|自動車デザイン|transportation design',
 '玩具|玩具设计|おもちゃ > 玩具|おもちゃ',
 '展示设计|会展设计|展示デザイン|ディスプレイデザイン > 展示设计|展示デザイン|ディスプレイデザイン|展示空間|空間演出',
 // 影像、表演、音乐
 '舞台美术|舞美|舞台设计|舞台デザイン|セノグラフィー|scenography > 舞台美術|舞台デザイン|舞台装置|セノグラフィー|scenography',
 '戏剧|话剧|演劇|シアター > 戏剧|演劇|シアター|theatre|theater',
 '编剧|剧本|剧本创作|脚本|シナリオ|screenwriting > 编剧|剧本|脚本|シナリオ|劇作|screenwriting',
 '导演|映画監督|directing > 导演|監督|映画演出|舞台演出|演出家',
 '剪辑|影视剪辑|映像編集|video editing > 剪辑|映像編集|video editing',
 '纪录片|ドキュメンタリー|documentary > 纪录片|ドキュメンタリー|記録映画|documentary',
 '广播|广播电视|电视|放送|テレビ|broadcasting > 广播|电视|放送|テレビ|ラジオ|broadcast',
 '传媒|传播学|マスコミ|マスコミュニケーション|メディアコミュニケーション > 传媒|媒体传播|マスコミ|マスコミュニケーション|メディアコミュニケーション|メディア学|ジャーナリズム',
 '新闻|新闻学|ジャーナリズム|journalism > 新闻|ジャーナリズム|journalism',
 '声优|配音|ボイスアクター|voice actor > 声優|配音|ボイスアクター',
 '声乐|ボーカル|ヴォーカル|vocal > 声楽|ボーカル|ヴォーカル|vocal',
 '钢琴|ピアノ|piano > 钢琴|ピアノ|piano',
 '小提琴|ヴァイオリン|バイオリン|violin > 小提琴|ヴァイオリン|バイオリン|violin',
 '吉他|guitar > 吉他|クラシックギター|ギターコース|guitar',
 '管弦乐|管弦乐团|オーケストラ|orchestra > 管弦楽|オーケストラ|orchestra',
 '流行音乐|ポピュラー音楽|ポップス|popular music > 流行音乐|ポピュラー|ポップス|popular music',
 '爵士|爵士乐|ジャズ|jazz > 爵士|ジャズ|jazz',
 '音乐剧|ミュージカル > 音乐剧|ミュージカル',
 '歌剧|オペラ|opera > 歌劇|オペラ',
 '声音设计|音响|音响设计|サウンドデザイン|sound design > 音響|声音设计|サウンド|sound',
 '录音|レコーディング|recording > 録音|レコーディング|recording',
 '电子音乐|コンピュータ音楽 > 電子音楽|电子音乐|コンピュータ音楽|エレクトロニックミュージック',
 '音乐治疗|音乐疗法|music therapy > 音楽療法|音乐治疗|music therapy',
 '芭蕾|バレエ|ballet > 芭蕾|バレエ|ballet',
 // 理工
 '计算机|计算机科学|电脑|コンピュータ|コンピュータサイエンス|computer science > 计算机|コンピュータ|情報工|情報科学|情報理工|ソフトウェア|computer',
 '软件|软件工程|ソフトウェア|software > 软件|ソフトウェア|software',
 '编程|程序设计|プログラミング|programming > 编程|プログラミング|programming',
 '网络安全|信息安全|セキュリティ|cybersecurity > 网络安全|セキュリティ|cybersecurity|information security',
 '人工智能|人工知能|机器学习|機械学習|artificial intelligence|machine learning > 人工智能|人工知能|知能情報|知能システム|機械学習|artificial intelligence|machine learning',
 '数据科学|大数据|データサイエンス|ビッグデータ|data science > 数据科学|データサイエンス|ビッグデータ|データ科学|data science',
 '机器人|机器人学|ロボット|ロボティクス|robotics > 机器人|ロボット|ロボティクス|メカトロニクス|robot',
 '生物技术|生物科技|生物工程|バイオテクノロジー|biotechnology > 生物技术|バイオテクノロジー|バイオサイエンス|バイオメディカル|バイオ環境|応用バイオ|生物工|生命工|biotech',
 '材料|材料科学|マテリアル|materials > 材料|マテリアル|material',
 '能源|エネルギー|energy > 能源|エネルギー|energy',
 '电子|电子工程|エレクトロニクス|electronics > 電子|エレクトロニクス|electronic',
 '航天|宇航|航空航天|aerospace > 航空|宇宙|aerospace',
 '城市规划|城市设计|都市デザイン|まちづくり|urban design|urban planning > 城市规划|城市设计|都市計画|都市デザイン|アーバンデザイン|アーバンプランニング|アーバニスト|まちづくり|urban design|urban planning',
 '统计|统计学|statistics > 統計|statistic',
 // 医疗、生活
 '护理|护士|看護|nursing > 护理|看護|nursing',
 '康复|康复治疗|リハビリテーション|リハビリ|rehabilitation > 康复|リハビリ|理学療法|作業療法|rehabilitation',
 '营养|营养学|栄養|nutrition > 营养|栄養|nutrition',
 '牙科|牙医|口腔医学|歯学|歯科|dentistry > 牙科|歯学|歯科|口腔|dentist',
 '兽医|獣医|veterinary > 兽医|獣医|veterinary',
 '针灸|鍼灸|acupuncture > 针灸|鍼灸|acupuncture',
 '助产|助産|midwifery > 助产|助産|midwife',
 '心理咨询|カウンセリング|counseling > 心理咨询|臨床心理|カウンセリング|counsel',
 '幼儿教育|学前教育|幼教|保育|early childhood > 幼児|幼教|学前教育|保育|こども|子ども',
 '体育|运动|スポーツ|sports > 体育|运动|運動|スポーツ|sports',
 '食品|食品科学|フードサイエンス|food science > 食品|食物|フードサイエンス|フードシステム|food',
 '美容|美妆|化妆|化妆品|ビューティ|コスメ|cosmetics|beauty > 美容|化妆|化粧|ビューティ|コスメティック|beauty|cosmetic',
 '社会福祉|福利|社会工作|社工|福祉|social work|welfare > 福祉|社会工作|social work|welfare',
 // 文科、商科
 '旅游|旅游管理|观光|ツーリズム|tourism > 旅游|観光|ツーリズム|tourism',
 '酒店|酒店管理|ホテル|ホスピタリティ|hospitality > 酒店|ホテル|ホスピタリティ|hotel|hospitality',
 '金融|ファイナンス|finance > 金融|ファイナンス|financ',
 '会计|アカウンティング|accounting > 会計|アカウンティング|accounting',
 '市场营销|营销|マーケティング|marketing > 营销|マーケティング|marketing',
 '国际贸易|贸易|国際ビジネス|グローバルビジネス|international business > 貿易|国際ビジネス|グローバルビジネス|international business',
 '物流|ロジスティクス|logistics > 物流|ロジスティクス|流通|logistics',
 '创业|起業|アントレプレナーシップ|entrepreneurship > 创业|起業|アントレプレナー|entrepreneur',
 '工商管理|企业管理|经营管理|经营学|マネジメント > 工商管理|経営|商学|マネジメント|management|business',
 '商科|商业|ビジネス > 商学|商科|商业|ビジネス|business',
 '法律|法学|law > 法学|法律|法科',
 '外语|外国語|foreign languages > 外语|外国語|foreign language',
 '英语|英文|英語|english > 英語|英文|英米|english',
 '韩语|韩国语|韓国語|コリア語|korean > 韩语|韓国語|朝鮮語|コリア|korea',
 '法语|フランス語|french > 法语|フランス|french',
 '德语|ドイツ語|german > 德语|ドイツ|german',
 '西班牙语|スペイン語|spanish > 西班牙|スペイン|spanish',
 '意大利语|イタリア語|italian > 意大利|イタリア|italian',
 '俄语|ロシア語|russian > 俄语|ロシア|russian',
 '翻译|口译|通訳|translation > 翻訳|通訳|translation',
 '历史|历史学|史学|history > 歴史|史学|history',
 '农业|农学|agriculture > 農学|農業|agricultur',
 '动物|畜牧|畜産|アニマルサイエンス|animal science > 动物|畜産|アニマル|animal',
 '可持续|可持续发展|サステナビリティ|サステナブル|sustainability > 可持续|サステナビリティ|サステナブル|sustainab',
].map(s => { const [a, b] = s.split('>').map(x => x.split('|').map(fz).filter(Boolean)); return {in: new Set([...a, ...b]), out: b}; });
const FZ_MEMO = new Map();
function fzSame(w){   // 和这个词整个一样的：两张表里对得上的都算
  const a = FZ_TERMS.filter(t => t.includes(w)).flat(), b = FZ_MORE.filter(t => t.in.has(w)).flatMap(t => t.out);
  return [...new Set([...b, ...a])].filter(Boolean);
}
const FZ_KEYS = [...new Set([...FZ_TERMS.flat(), ...FZ_MORE.flatMap(t => [...t.in])])].filter(k => k && k.length > 1).sort((a, b) => b.length - a.length);
const fzEn = x => /^[a-z0-9]+$/.test(x);
function fzForms(k){   // 拼合成词时，一段可以换成哪些写法：原来的字在最前，再是假名、汉字；英文另放一边（只和英文拼）
  const a = [...new Set([...fzSame(k), ...FZ_MORE.filter(t => t.in.has(k)).flatMap(t => [...t.in])])].filter(x => x !== k && !FZ_KEYS.some(y => y.length > 1 && y !== x && /でざいん$|设计$|design$/.test(x) && x.endsWith(y)));
  const ja = a.filter(x => !fzEn(x)).sort((x, y) => /[ぁ-ゖ]/.test(y) - /[ぁ-ゖ]/.test(x)), en = a.filter(fzEn); return {ja: (fzEn(k) ? ja : [k, ...ja]).slice(0, 6), en: (fzEn(k) ? [k, ...en] : en).slice(0, 3)};
}
function fzJoin(w){   // 表里没有的合成词（动画设计、服装工艺……）：拆成认得的几段，各换成别的叫法再拼回去。排名靠前的写法先用；前一段和后一段重复的字只写一次（電影＋映画演出 → 映画演出）
  const seg = []; let i = 0, n = 0;
  while (i < w.length) { const k = FZ_KEYS.find(x => w.startsWith(x, i)); if (k) { seg.push(fzForms(k)); i += k.length; n++; } else { const q = seg[seg.length - 1]; if (q && q.raw) { q.ja[0] += w[i]; q.en[0] += w[i]; } else seg.push({raw: true, ja: [w[i]], en: [w[i]]}); i++; } }
  if (n < 2) return [];
  const mix = (k, max) => seg.reduce((a, s) => a.flatMap(x => s[k].map((y, r) => ({t: y.startsWith(x.e) ? x.t + y.slice(x.e.length) : x.t + y, e: y, r: x.r + r}))).sort((x, y) => x.r - y.r).slice(0, 60), [{t: '', e: '', r: 0}]).map(x => x.t).filter(x => x && x !== w).slice(0, max);
  const en = mix('en', 4); return [...new Set([...mix('ja', 15 - en.length), ...en])];
}
function fzWord(w){
  if (FZ_MEMO.has(w)) return FZ_MEMO.get(w); let r = fzSame(w);
  if (!r.length) { const g = FZ_TERMS.find(t => t.some(x => x && w.length >= 2 && x.startsWith(w))); r = g ? g.filter(Boolean) : /^[ぁ-ゖ]{3,}$/.test(w) ? (FZ_MORE.find(t => t.out.some(x => x.startsWith(w))) || {out: []}).out : []; }   // 只打了前几个字；新补的词只认假名，免得「工业」变成「工业设计」、「mac」变成 machine learning
  if (!r.length) r = fzJoin(w);
  r = r.length ? r : [w]; if (FZ_MEMO.size > 500) FZ_MEMO.clear(); FZ_MEMO.set(w, r); return r;
}
fzHit = function(query, hay){
  const words = String(query || '').trim().split(/[\s　]+/).map(fz).filter(Boolean);
  return !words.length || words.every(w => hay.includes(w) || fzWord(w).some(x => hay.includes(x)));
};
