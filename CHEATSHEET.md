# GitHub 一页纸小抄

打印出来贴在显示器边上。命令里的 `我的项目`、`用户名/仓库名` 换成你自己的。

## 登录

```bash
gh auth login --hostname github.com --git-protocol https --web   # 浏览器登录（推荐）
gh auth login --hostname github.com --git-protocol https --with-token   # 粘贴令牌
gh auth status --hostname github.com                              # 看现在登录的是谁
```

浏览器登录会给你一个 8 位设备码（形如 `WDJB-4K9M`），去 <https://github.com/login/device> 输入，
点 `Continue` → `Authorize github`。

## 每天都会用到的四条

```bash
git clone https://github.com/用户名/仓库名.git          # 下载别人的项目
gh repo create 我的项目 --public --source=. --push     # 把当前文件夹变成仓库并推上去
git add . && git commit -m "改了什么" && git push       # 改完代码：暂存 → 提交 → 上传
gh repo view --web                                     # 在浏览器里打开当前项目
```

## 第一次推代码之前

```bash
git config --global user.name  "你的名字"
git config --global user.email "你的GitHubID+用户名@users.noreply.github.com"
```

邮箱用 GitHub 的 noreply 地址，既能在提交记录里显示你，又不会公开真实邮箱。
（不知道 ID？`gh api user --jq .id`）

## 连不上 GitHub 的时候

```powershell
$env:HTTPS_PROXY = "http://127.0.0.1:7890"   # 按你代理软件里的端口改
gh auth status --hostname github.com
```

| 现象 | 大概是 | 怎么办 |
| --- | --- | --- |
| `no such host` | DNS | 换网络 / 开代理 |
| `connection timed out` | 连不上 | 开代理 |
| `tls: handshake failure` | 握手被断 | 开代理，或改用令牌 |
| `Bad credentials` | 令牌不对/过期 | 重新生成令牌 |

## 令牌要什么权限

<https://github.com/settings/tokens> → `Generate new token (classic)`，勾：

- `repo`（读写仓库）
- `read:org`（读组织信息）
- `gist`（代码片段）

令牌只显示一次，复制完自己找地方存好。泄露了就去同一个页面 `Delete` 掉。

## 忘了命令怎么办

```bash
gh auth login --help
gh repo --help
```

或者直接再跑一次向导：`node bin/gh-login-tui.mjs`。
