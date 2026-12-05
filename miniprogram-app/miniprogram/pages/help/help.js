const i18n = require("../../utils/i18n");

const CONTENT = {
  zh: {
    title: "使用帮助",
    intro: "旅行 AA 帮你和朋友记录旅行中的每一笔花费，自动算出谁该给谁转多少钱。",
    sections: [
      {
        icon: "👤",
        title: "设置头像和昵称",
        steps: [
          "打开小程序会自动用微信身份登录，不需要注册。",
          "首页点「我的」，点头像选择微信头像，在昵称栏点一下可以直接用微信昵称，然后点「保存」。",
        ],
        tips: ["朋友在群里看到的就是这个昵称，建议用大家认识的名字。"],
      },
      {
        icon: "🧳",
        title: "创建旅行群组",
        steps: [
          "首页点「+ 新建旅行」。",
          "填写目的地、开始和结束日期（可不填），选择默认币种。",
          "点「创建」。任何成员都可以点「✎ 修改标题」随时修改。",
        ],
      },
      {
        icon: "🔗",
        title: "邀请朋友入群",
        steps: [
          "进入群组 →「成员」标签。",
          "点「分享到微信群 / 好友」，选择旅行群或好友发送。",
          "朋友点开卡片就会自动加入。",
          "也可以复制邀请码发给朋友，对方在首页底部「输入邀请码加入」。",
        ],
        tips: [
          "创建者可以「重新生成」邀请码，旧的分享卡片和邀请码会失效。",
          "有没结清的账时不能退群或被移除。",
        ],
      },
      {
        icon: "✍️",
        title: "记一笔账",
        steps: [
          "在群组里点底部的「+ 记一笔」。",
          "填写说明、金额和币种。",
          "付款人默认是你；别人付的可以替他记，在「付款人」里选他。",
          "选择分摊方式：「均分」勾选参与的人；「自定义金额」给每人填金额，合计必须等于总金额。",
          "点「提交」。",
        ],
      },
      {
        icon: "📷",
        title: "拍照 / 截图识别",
        steps: [
          "在「记一笔」页面点「拍照 / 截图识别」，拍小票或选择微信 / 支付宝支付截图。",
          "识别后自动填入金额、日期和商户；识别出多个数字时，点选正确的那个。",
          "核对无误后再提交。",
        ],
        tips: ["图片只用于识别，识别完就会删除。"],
      },
      {
        icon: "⊞",
        title: "批量添加多笔",
        steps: [
          "在「账单」标签点「⊞ 批量添加」。",
          "先设好默认的付款人、日期、币种和参与人。",
          "粘贴文字：每行写一笔「说明 金额」，例如「晚饭 400」，点「识别并添加」。",
          "或点「批量识别截图」一次选多张。",
          "某一笔不一样，点「调整」单独修改。",
          "确认底部合计后点「提交」。",
        ],
        tips: ["批量添加只支持均分。有一笔填错时整批都不会保存。"],
      },
      {
        icon: "💰",
        title: "看谁该给谁多少钱",
        steps: [
          "进入群组默认是「余额」标签。",
          "每一行是你和一位朋友之间的总账：红色是你要转给他，绿色是他要转给你。",
          "双方互欠会自动相减，只显示净额；不同币种分开显示，不做汇率换算。",
          "「群组概览」能看到每个人垫付了多少、应该分摊多少。",
        ],
      },
      {
        icon: "✅",
        title: "结清账目",
        steps: [
          "转账后，欠钱的人点「我已转账」，对方点「确认收到」后两人之间的账全部结清。",
          "收款的人也可以直接点「已收到」。",
          "也可以打开某笔账单，由付款人或记录人给每个人打勾，或「整笔标记结清」。",
        ],
      },
      {
        icon: "✏️",
        title: "修改与删除",
        steps: [
          "只有记这笔账的人能修改或删除。",
          "一笔账只要有人结清过就会锁定，先取消勾选才能编辑。",
          "群组创建者可以在「成员」页删除整个群组。",
        ],
      },
      {
        icon: "❓",
        title: "常见问题",
        steps: [
          "人民币和日元都显示 ¥？——人民币带两位小数，日元没有小数。",
          "日元、韩元提示金额格式不对？——这些币种请填整数。",
          "看不到某个群？——只有成员能看到，请让群里的人分享邀请给你。",
        ],
      },
    ],
  },
  en: {
    title: "Help",
    intro: "Trip Split records every shared cost on a trip and works out who should pay whom.",
    sections: [
      {
        icon: "👤",
        title: "Set your avatar and name",
        steps: [
          "You're signed in with WeChat automatically — no registration.",
          "Tap “Me” on the home page, tap the avatar to pick your WeChat photo, tap the name field to use your WeChat nickname, then “Save”.",
        ],
        tips: ["This is the name friends see in the group."],
      },
      {
        icon: "🧳",
        title: "Create a trip",
        steps: [
          "Tap “+ New trip”.",
          "Enter the destination, optional dates and default currency.",
          "Tap “Create”. Any member can change it later with “✎ Edit title”.",
        ],
      },
      {
        icon: "🔗",
        title: "Invite friends",
        steps: [
          "Open the trip → “Members”.",
          "Tap “Share to a WeChat chat” and send it to your trip chat or a friend.",
          "Friends join by opening the card.",
          "Or copy the invite code; they enter it under “Join with an invite code” on the home page.",
        ],
        tips: [
          "The creator can regenerate the code; old cards and codes stop working.",
          "Members with unsettled balances can't leave or be removed.",
        ],
      },
      {
        icon: "✍️",
        title: "Add an expense",
        steps: [
          "Tap “+ Add expense” in a trip.",
          "Enter a description, amount and currency.",
          "“Paid by” defaults to you — pick someone else to record for them.",
          "Split equally (tick who took part) or with custom amounts (must add up).",
          "Tap “Submit”.",
        ],
      },
      {
        icon: "📷",
        title: "Scan a receipt",
        steps: [
          "On “Add expense”, tap “Scan receipt / screenshot”.",
          "Amount, date and merchant are filled in; tap the right amount if several are found.",
          "Check, then submit.",
        ],
        tips: ["Images are deleted right after recognition."],
      },
      {
        icon: "⊞",
        title: "Add many at once",
        steps: [
          "On “Expenses”, tap “⊞ Batch add”.",
          "Set the default payer, date, currency and participants.",
          "Paste one expense per line (“Dinner 400”) and tap “Add lines”, or scan several screenshots.",
          "Tap “Adjust” on a row that differs.",
          "Check the total and submit.",
        ],
        tips: ["Batch add splits equally. If any row is invalid nothing is saved."],
      },
      {
        icon: "💰",
        title: "See who owes whom",
        steps: [
          "A trip opens on “Balances”.",
          "Each row is your total with one friend: red — you owe them, green — they owe you.",
          "Both directions are netted; currencies are kept separate.",
          "“Group overview” shows what each person paid and owes.",
        ],
      },
      {
        icon: "✅",
        title: "Settle up",
        steps: [
          "After paying, tap “I've paid”; the other person taps “Confirm” and everything between you is settled.",
          "The receiver can also tap “Received” directly.",
          "Or tick shares inside an expense, or “Mark all settled”.",
        ],
      },
      {
        icon: "✏️",
        title: "Edit & delete",
        steps: [
          "Only the person who added an expense can edit or delete it.",
          "Settled expenses are locked; untick first.",
          "The creator can delete the trip from “Members”.",
        ],
      },
      {
        icon: "❓",
        title: "FAQ",
        steps: [
          "CNY and JPY both show ¥? — CNY has two decimals, JPY none.",
          "“Invalid amount” for JPY/KRW? — use whole numbers.",
          "Can't see a trip? — ask a member to share an invite.",
        ],
      },
    ],
  },
};

Page({
  data: { c: CONTENT.zh },
  onLoad() {
    const c = CONTENT[i18n.lang()];
    this.setData({ c });
    wx.setNavigationBarTitle({ title: c.title });
  },
});
