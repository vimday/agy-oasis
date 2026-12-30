import AppKit
import Foundation

// OasisDesktopPetZhTw.swift
// Lightweight Simplified -> Traditional Chinese (Taiwan usage) converter for native macOS pet menus,
// quips, and status pills, mirroring packages/i18n/src/zh-tw.ts with zero external dependencies.

enum PetZhTw {
    private static let phrases: [(String, String)] = [
        ("右键菜单", "右鍵選單"), ("快捷键", "快速鍵"), ("默认", "預設"), ("恢复默认", "恢復預設"),
        ("正在运行", "正在執行"), ("运行中", "執行中"), ("后台", "背景"), ("运行", "執行"),
        ("保存", "儲存"), ("自定义", "自訂"), ("本地", "本機"), ("缓存", "快取"),
        ("文件", "檔案"), ("窗口", "視窗"), ("设置", "設定"), ("菜单", "選單"),
        ("插件", "外掛"), ("刷新", "重新整理"), ("搜索", "搜尋"), ("打开", "開啟"),
        ("加载", "載入"), ("链接", "連結"), ("屏幕", "螢幕"), ("全屏", "全螢幕"),
        ("日志", "日誌"), ("代码", "程式碼"), ("支持", "支援"), ("兼容", "相容"),
        ("拖动", "拖曳"), ("拖拽", "拖曳"), ("滚动", "捲動"), ("当前", "目前"),
        ("用户", "使用者"), ("消息", "訊息"), ("发送", "傳送"), ("禁用", "停用"),
        ("反馈", "意見回饋"), ("界面", "介面"), ("音频", "音訊"), ("计划", "計畫"),
        ("规划", "規劃"), ("治愈", "治癒"), ("发梢", "髮梢"), ("蓝发", "藍髮"), ("头发", "頭髮"),
        ("光标", "游標"), ("鼠标", "滑鼠"), ("网络", "網路"), ("服务器", "伺服器"),
    ]

    private static let charMap: [Character: Character] = {
        let pairs = Array("万萬与與个個为為义義于於产產仅僅从從仓倉们們价價优優会會传傳体體余餘侧側关關内內写寫准準减減凑湊凭憑击擊划劃则則刚剛创創删刪务務动動区區协協单單占佔却卻历歷压壓参參发發变變号號后後听聽启啟周週响響唤喚围圍图圖圆圓场場声聲处處备備复復头頭夹夾实實审審对對导導将將尝嘗尽盡层層带帶帮幫并並广廣库庫应應开開异異强強归歸当當录錄径徑忆憶态態总總战戰执執扩擴扬揚抢搶护護报報担擔拦攔择擇挂掛换換据據数數断斷无無旧舊时時昵暱显顯暂暫机機权權条條来來栏欄树樹样樣档檔检檢汇彙没沒洁潔浅淺测測浏瀏滚滾满滿点點热熱状狀独獨环環现現电電监監盘盤码碼确確碍礙离離积積称稱稳穩筛篩签籤简簡类類紧緊级級线線组組细細织織终終结結给給络絡绝絕统統继繼续續缓緩编編缩縮网網联聯脑腦范範营營补補装裝观觀规規视視览覽触觸计計订訂认認让讓议議记記许許设設访訪证證识識诊診试試话話询詢该該详詳语語误誤说說请請读讀调調败敗账帳费費资資转轉轮輪软軟载載较較辅輔辑輯输輸边邊过過运運这這进進远遠违違连連迟遲适適选選遥遙邮郵采採钟鐘钥鑰钮鈕链鏈销銷错錯键鍵钉釘长長闭閉问問闲閒间間阅閱队隊阶階际際险險随隨隐隱静靜页頁顶頂项項顺順顿頓预預频頻题題额額风風馈饋驻駐验驗骤驟麦麥标標云雲里裡冲衝贴貼弹彈质質决決责責构構负負吗嗎还還员員属屬绘繪帧幀节節讨討论論跃躍诉訴团團笔筆钩鉤专專宽寬达達针針评評丢丟弃棄获獲谧謐雾霧绿綠轨軌迹跡净淨灵靈绒絨闪閃烁爍绯緋绕繞踪蹤彻徹词詞块塊释釋谈談极極扫掃经經齐齊绪緒购購买買维維铺鋪迁遷滞滯册冊办辦学學盖蓋纯純纲綱胶膠脚腳觉覺么麼脉脈晕暈缝縫红紅渐漸画畫悬懸亿億币幣种種国國扰擾译譯双雙纳納飞飛叠疊阈閾鉴鑑约約气氣挡擋纸紙书書兰蘭矿礦鲜鮮两兩术術栈棧脱脫绑綁轻輕匀勻撑撐饰飾锁鎖毕畢赖賴桥橋汉漢欢歡灯燈纪紀趋趨势勢兴興见見艺藝琴琴韵韻温溫昼晝蓝藍晨晨鹤鶴滤濾阵陣仪儀谱譜钢鋼猫貓缀綴萨薩诺諾贝貝尔爾农農爱愛丽麗丝絲鸣鳴赛賽挥揮侣侶东東乐樂侠俠几幾别別摊攤樱櫻欧歐毡氈润潤铁鐵锦錦鲤鯉懒懶拨撥摆擺鲸鯨鱼魚庆慶钛鈦壳殼车車华華胜勝戏戲宠寵寻尋拥擁颗顆翘翹竖豎喷噴腾騰饭飯饼餅舱艙儿兒亚亞门門阳陽笺箋铜銅缮繕纹紋鸟鳥银銀龙龍烫燙滚滾爪爪")
        var map: [Character: Character] = [:]
        map.reserveCapacity(pairs.count / 2)
        var i = 0
        while i + 1 < pairs.count {
            map[pairs[i]] = pairs[i + 1]
            i += 2
        }
        return map
    }()

    static func convert(_ input: String) -> String {
        guard !input.isEmpty else { return input }
        var hasCjk = false
        for s in input.unicodeScalars where s.value >= 0x3400 {
            hasCjk = true
            break
        }
        guard hasCjk else { return input }
        var out = input
        for (src, dst) in phrases where out.contains(src) {
            out = out.replacingOccurrences(of: src, with: dst)
        }
        var result = ""
        result.reserveCapacity(out.count)
        for ch in out {
            result.append(charMap[ch] ?? ch)
        }
        return result.replacingOccurrences(of: "批準", with: "批准")
    }

    static func apply(to menu: NSMenu) {
        menu.title = convert(menu.title)
        for item in menu.items {
            item.title = convert(item.title)
            if let sub = item.submenu { apply(to: sub) }
        }
    }
}
