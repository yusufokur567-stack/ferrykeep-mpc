# Ferrykeep MPC 安装指南

[返回 README](../README.md)

## 安装 Chrome 扩展

1. 在 GitHub 仓库中选择 **Code → Download ZIP**，然后解压。
2. 在 Chrome 中打开 `chrome://extensions`，启用**开发者模式**。
3. 点击**加载已解压的扩展程序**，选择解压后的 `extension` 文件夹。
4. 打开 ChatGPT、Claude 或 Gemini 中的一段对话。点击 **Ferrykeep MPC**，选择目标应用，检查草稿后再发送。

本地使用无需注册账户或搭建服务器。扩展界面目前使用土耳其语。**Proje kaydı** 是项目记录，**Proje hafızası** 是项目记忆，**Ortak MCP hafızası** 是发布入口。

## 可选：共享项目记忆

1. 按照 [服务器部署步骤](../README.md#optional-shared-project-memory) 在 Cloudflare Workers 上部署自己的 HTTPS 服务。
   在仓库根目录运行 `npm ci`，将 `wrangler.example.toml` 复制为 `wrangler.toml`，并填写你自己的 Worker 名称和 HTTPS 源地址。按主指南在仓库外创建密钥文件，然后运行 `npx wrangler login` 和 `npx wrangler deploy --strict --secrets-file /path/to/private/secrets.json`。
2. 打开服务器的 `/account`，创建账户、保存登录密钥并新建项目。保管该项目的发布密钥和连接器授权密钥。
3. 在 Chrome 扩展中打开 **Proje hafızası → Ortak MCP hafızası**。输入服务器的 HTTPS 地址和项目发布密钥，再发布本地项目。
4. 在 ChatGPT、Claude 或 Gemini 中添加自定义 OAuth 连接器，地址填写 `https://YOUR-HOST/mcp`。如需选择注册方式，使用动态注册。仅在 Ferrykeep 授权页面输入该项目的授权密钥。
5. 在新的对话中，让助手读取当前决定或查找已保存的文件。授权仅限所选项目的只读访问。
