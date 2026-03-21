# 小红书爆款改写器

这是一个最小可运行的网页应用，当前已按你提供的 `curl` 改为调用 `Responses API`：

- 页面输入原始文字
- 点击按钮后调用本地后端
- 后端再请求字节火山方舟 API
- 返回改写后的文案并显示在页面上

## 启动

```bash
node server.js
```

然后打开 `http://127.0.0.1:3000`

## 环境变量

项目默认从 `.env` 读取以下配置：

```env
ARK_API_KEY=your_api_key
ARK_BASE_URL=https://ark.cn-beijing.volces.com/api/v3
ARK_MODEL_ID=doubao-seed-2-0-lite-260215
HOST=127.0.0.1
PORT=3000
```

## 调用方式

后端会向：

```text
POST https://ark.cn-beijing.volces.com/api/v3/responses
```

发送请求，并读取返回结果中的文本内容。

## 注意

如果你之后更换账号或模型，只需要改 `.env` 里的：

- `ARK_API_KEY`
- `ARK_MODEL_ID`

参考：

- https://www.volcengine.com/docs/82379/1958520
- https://www.volcengine.com/docs/82379/1783703
