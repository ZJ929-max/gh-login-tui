// 所有中文文案集中在这里。想改口气只动这个文件。

export const BRAND = "gh 登录向导 · 中国宝宝版";

export const GLOSSARY = [
  {
    term: "GitHub",
    plain: "放代码的网站。你的项目放上去，别人能看、能下载；别人的项目你也能拉下来。",
    more: "网址是 github.com。公开仓库谁都能看，私有仓库只有你和被邀请的人能看。",
  },
  {
    term: "gh",
    plain: "GitHub 官方的小工具，在命令行里替你办事。",
    more: "建仓库、看议题、登录账号都靠它。登录凭证它自己存进系统的凭证库，之后 git 推代码也用这一份。",
  },
  {
    term: "git",
    plain: "管代码版本的工具，gh 的搭档。",
    more: "gh 负责跟 GitHub 打交道，git 负责记住你每次改了什么。推代码时两个都要用。",
  },
  {
    term: "命令行 / 终端",
    plain: "一个黑框框。你打字，它执行。",
    more: "不是黑客专用。今天你只需要按回车和方向键，剩下的我来。",
  },
  {
    term: "令牌 token",
    plain: "一串很长的密码，给程序用的，不是你登录网站的那个密码。",
    more: "能随时作废，也能限制权限。但一旦泄露，别人就能用它动你的仓库。别发给任何人。",
  },
  {
    term: "浏览器登录（OAuth）",
    plain: "不用把密码交给程序，只在网页上点两下授权。",
    more: "程序拿到的是一张许可证，碰不到你的密码。手机也能完成，跟电脑在同一个网络就行。",
  },
  {
    term: "设备码",
    plain: "网页上要你输入的 8 位字母，用来证明这台电脑是你在登录。",
    more: "形如 A4F8-54DD。15 分钟内有效，用一次就作废。别人拿到也没用，他还得有你的账号。",
  },
  {
    term: "HTTPS / SSH",
    plain: "把代码送到 GitHub 的两种方式。",
    more: "HTTPS 用账号凭证，配好就能用，最省事。SSH 用一对密钥，要先配钥匙，适合经常推代码的人。新手选 HTTPS。",
  },
  {
    term: "代理 proxy",
    plain: "一个中间人，帮你绕路访问连不上的网站。",
    more: "Clash、V2Ray 这类软件会在本机开一个端口，常见的是 7890。它开着，gh 才连得上。这个向导不会替你改代理设置。",
  },
  {
    term: "仓库 repository",
    plain: "一个项目文件夹，也就是 GitHub 上的一个项目。",
    more: "一个仓库 = 一个文件夹 + 全部历史记录。公开仓库谁都能看，私有仓库只有你和被邀请的人能看。",
  },
];

export const REGISTER_STEPS = [
  "打开 github.com/signup。按 o 我帮你开。",
  "填邮箱，设密码（至少 8 位，别跟别的网站用同一个），再起个用户名。",
  "用户名只能用字母、数字和短横线。它会出现在你的主页地址里，想好再定——以后能改，但旧链接会失效。",
  "去邮箱收 6 位验证码。QQ、163 的信有时会进垃圾箱，翻一下。",
  "遇到拼图验证就跟着做。过不去就换手机流量再试。",
  "注册完回这里，按回车，接着登录。",
];

export const BROWSER_PAGE_STEPS = [
  "页面标题是 Device activation。把上面 8 个字符填进输入框。",
  "点绿色的 Continue（继续）。",
  "下一页是 Authorize GitHub CLI。点绿色的 Authorize github（授权）。",
  "它要密码或 6 位验证码就照填。那是在 github.com 上填，不是给我。",
  "看到 Congratulations, you're all set! 就成了。回到这个窗口。",
];

export const CHEATSHEET = [
  "gh auth status                      # 看现在登录的是谁、有没有过期",
  "git clone https://github.com/用户名/仓库名.git   # 把项目下载到本地",
  "gh repo create 我的项目 --public --source=. --push  # 把当前文件夹变成新仓库并推上去",
  "git add . && git commit -m \"第一次提交\" && git push   # 改完代码后提交并上传",
  "gh repo view --web                  # 在浏览器里打开当前项目",
];

export const NEXT_STEPS = [
  ["把项目传上 GitHub", "gh repo create 我的项目 --public --source=. --push"],
  ["把别人的项目拉到本地", "git clone https://github.com/用户名/仓库名.git"],
  ["以后换了电脑", "gh auth login --hostname github.com"],
];

export const ERRORS = {
  tls: {
    title: "连不上 GitHub：握手被掐断",
    why: "能连到服务器，但加密握手没走完就断了。国内直连常这样，不是你操作错了。",
    todo: [
      "打开代理软件，确认它在跑。",
      "它只开了规则模式的话，把 github.com 加进去，或者临时切全局。",
      "回来按回车（或 r）再试；不想弄代理，按 t 改用令牌。",
    ],
  },
  dns: {
    title: "网络没通：域名解析不了",
    why: "要么网断了，要么 DNS 查不到 github.com 的地址。拔了网线、关了 Wi-Fi、代理没开，都会长这样。",
    todo: [
      "先看看别的网站能不能开，比如 baidu.com。",
      "都打不开：检查 Wi-Fi / 网线，或者切手机热点。",
      "只有 GitHub 不行：开代理，回来按回车（或 r）重试。",
    ],
  },
  conn: {
    title: "连接被中途断开",
    why: "连上过，但连接被对方或中间设备掐断了。代理不稳、防火墙、网络抖动都会这样。",
    todo: [
      "按回车（或 r）再试一次。",
      "在用代理的话，换个节点，或把「规则模式」临时切成全局。",
      "还不行就按 t 用令牌登录。",
    ],
  },
  server: {
    title: "GitHub 自己出问题了",
    why: "GitHub 返回了 5xx。是它那边在抽风，不是你操作错了。",
    todo: [
      "等两三分钟，按回车重试。",
      "想知道是不是全站故障：githubstatus.com。",
      "不想等就按 t 用令牌登录。",
    ],
  },
  timeout: {
    title: "连 GitHub 超时",
    why: "请求发出去了，一直没回音。网络抖动、代理没生效，或者 GitHub 自己抽风，都会这样。",
    todo: [
      "等半分钟，按回车（或 r）再试。偶尔就是慢。",
      "换个网络试试，比如手机热点，能排除是不是这条线的问题。",
      "在用代理的话，确认端口没写错，常见的是 7890。",
    ],
  },
  proxy: {
    title: "代理没起作用",
    why: "你设了代理，但这次连接没走通。可能端口不对、代理软件没开，或者规则把它排除了。",
    todo: [
      "确认代理软件在跑，端口和环境变量里写的一致。",
      "在 PowerShell 里试：curl.exe -x http://127.0.0.1:7890 https://api.github.com",
      "还不行就用令牌登录，它对网络宽容一些。",
    ],
  },
  auth: {
    title: "令牌没通过",
    why: "GitHub 说这串无效，或者权限不够。可能复制时漏了字符、过期了，或者没勾够权限。",
    todo: [
      "重新复制一次，别把空格带进去。令牌通常以 ghp_ 或 github_pat_ 开头。",
      "去 github.com/settings/tokens 看看它过没过期，勾没勾 repo、read:org、gist。",
      "按 Esc 回去，改用浏览器登录，不容易出错。",
    ],
  },
  prompt: {
    title: "gh 要一个真终端才肯提问",
    why: "这个窗口在 gh 眼里不是交互终端，它不弹问题。",
    todo: [
      "按回车，我把终端交给它，你在下面按几下就行。",
      "或者按 Esc 回去，改用「粘贴令牌」登录。",
    ],
  },
  denied: {
    title: "网页上点了「取消」",
    why: "GitHub 那边没把授权给我，这次就没成。点错了也没关系。",
    todo: [
      "按回车再来一次。这次在网页上点绿色的 Authorize（授权）。",
      "不想用浏览器，就按 Esc 回去用「粘贴令牌」。",
    ],
  },
  expired: {
    title: "设备码过期了",
    why: "设备码 15 分钟内有效，超时就作废。离开一会儿，或者刚才卡太久，都会这样。",
    todo: [
      "按回车重新拿一个新码。",
      "这次拿到就尽快去网页上输，别放着。",
    ],
  },
  oldgh: {
    title: "gh 版本太旧，不认识这个参数",
    why: "这台机器上的 gh 是老版本，新的参数它不认识。升级一下就好，不升级也能用手动模式登录。",
    todo: [
      "按 Esc 回去，按 m 用手动模式，照样能登录。",
      "想升级：winget upgrade --id GitHub.cli（或者去官网下新版）。",
      "升级完按回车重试。",
    ],
  },
  ratelimit: {
    title: "GitHub 让先歇一会儿",
    why: "短时间内请求太多，GitHub 会先挡一阵子。一般是等几分钟就好。",
    todo: [
      "等五分钟，按回车重试。",
      "如果一直这样，看看代理是不是在反复断线重连。",
      "也可以按 Esc 改用令牌登录，它对频率限制更宽松。",
    ],
  },
  terminal: {
    title: "这个终端跑不了 gh 的交互界面",
    why: "你像是在 Git Bash / MinTTY 里运行。它们没有真正的终端，gh 弹不出问题。",
    todo: [
      "改用 Windows Terminal、cmd 或 PowerShell 再跑一次。",
      "或者在这里按 m 走手动模式；不行就按 t 用令牌。",
    ],
  },
  browser: {
    title: "浏览器没打开",
    why: "系统没能调起默认浏览器。登录本身还没失败——链接和码都在上面。",
    todo: [
      "手动复制链接打开：https://github.com/login/device",
      "把屏幕上的 8 位码填进去，授权完回来按回车。",
      "也可以按 m 换手动模式。",
    ],
  },
  storage: {
    title: "登录成功了，但凭证存不进去",
    why: "系统凭证库（Windows 凭据管理器 / 钥匙串）没响应，或者权限不够。",
    todo: [
      "按回车再试一次，偶尔是临时的。",
      "确认 Windows 的 Credential Manager 服务（VaultSvc）在运行。",
      "实在不行，在终端手动跑 gh auth login --insecure-storage（明文保存，自己权衡）。",
    ],
  },
  envtoken: {
    title: "环境变量里有现成的 GH_TOKEN",
    why: "gh 会优先用环境变量里的令牌，你这次的登录可能被它盖住。",
    todo: [
      "关掉这个窗口，重新开一个（临时变量就没了）。",
      "永久清掉：setx GH_TOKEN \"\"，然后开新窗口。",
      "再运行向导。",
    ],
  },
  stale: {
    title: "本机存着的登录凭证失效了",
    why: "之前登录过，但那串凭证过期或被撤销了。gh 让你重新授权。",
    todo: [
      "按回车重新登录，会覆盖旧凭证。",
      "还不行，先在终端跑 gh auth logout -h github.com，再回来。",
      "或者按 t 用令牌登录。",
    ],
  },
  permission: {
    title: "这个账号没有权限做这件事",
    why: "令牌少了 scope，或者组织开了 SAML / SSO，要求额外授权。",
    todo: [
      "按 t 用令牌登录，生成时勾上 repo、read:org、gist。",
      "组织开了 SAML：先去组织的 SSO 页面授权这个令牌。",
      "不确定就问管理员。",
    ],
  },
  http: {
    title: "GitHub 回了一个没预料到的状态码",
    why: "请求到了 GitHub，但它返回了 4xx。常见于地址写错、企业版路径不对，或代理篡改。",
    todo: [
      "按回车重试一次。",
      "确认 hostname 是 github.com（不是企业版地址）。",
      "在用代理的话，关掉再试。",
    ],
  },
  git: {
    title: "找不到 git",
    why: "gh 有些操作要调用 git，但这台机器上没有它，或者不在 PATH 里。",
    todo: [
      "装一个 Git（https://git-scm.com），装完重开窗口。",
      "只想先登录：gh 登录本身不依赖 git，按回车可以再试。",
      "装好后按 r 重新体检。",
    ],
  },
  ssh: {
    title: "SSH 连 GitHub 失败",
    why: "22 端口被墙、密钥没配好，或者 known_hosts 不认 GitHub。",
    todo: [
      "新手建议改用 HTTPS：按 Esc 返回，选 HTTPS 重来。",
      "想用 SSH：先用 ssh -T git@github.com 测一下。",
      "公司网络封 22 端口的话，配 ssh.github.com:443。",
    ],
  },
  network: {
    title: "请求 GitHub 时失败了",
    why: "拿到了一个网络错误，但没能归到具体哪一类。通常是网络或代理在中间作怪。",
    todo: [
      "按回车（或 r）再试一次。",
      "按 p 让这次重试走本机代理（如果体检发现过端口）。",
      "还不行就按 t 用令牌登录。",
    ],
  },
  unknown: {
    title: "gh 报了个我没见过的错",
    why: "别急，这不代表你做错了。它最后说的话我贴在下面，可以直接搜，也可以发给懂行的人。",
    todo: [
      "按回车（或 r）重试一次。偶尔是网络抽风。",
      "按 m 把终端交给 gh，用它的界面再试一次。",
      "按 Esc 回去，改用令牌登录。",
    ],
  },
};