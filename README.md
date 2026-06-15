# 燕子窠自然条件对茶叶种植的影响

这是一个初中地理课堂交互式作业网页应用，主题为“因地制宜发展农业——燕子窠自然条件对茶叶种植的影响”。

## 新增登录方式

- 任意同一局域网电脑、平板、手机都可以打开课堂网址登录。
- 学生选择“学生登录”，填写姓名和小组后进入学生端作答。
- 教师选择“教师登录”，输入教师口令后进入教师端查看全班数据。
- 默认教师口令：`tea123`
- 如需修改教师口令，可在启动前设置环境变量 `TEACHER_PASSWORD`，不设置时默认 `tea123`。

```powershell
$env:TEACHER_PASSWORD="你的新口令"
npm start
```

## 运行

电脑需要安装 Node.js 18 或以上版本。

```powershell
cd C:\Users\LENOVO\Documents\Codex\2026-06-15\1-2-3-4-5-6\outputs\yanzike-tea-agriculture-app
npm start
```

教师电脑本机访问：

```text
http://localhost:3000
```

同一局域网其他电脑或平板访问：

```text
http://教师电脑IP:3000
```

当前检测到的无线网 IP 是：

```text
http://192.168.1.16:3000
```

应用登录页会自动显示“其他电脑/平板访问地址”，可以直接复制后发给学生。

## 免费公网部署

推荐先用 Render 免费 Web Service 部署。部署后会得到一个公网地址，学生和教师在任意电脑上都可以打开登录。

详细步骤见：

```text
DEPLOY_RENDER_FREE.md
```

如果其他电脑打不开，请检查：

- 所有设备是否连接同一个 Wi-Fi 或局域网。
- Windows 防火墙是否允许 Node.js 或 3000 端口通过。
- 教师电脑 IP 是否变化，可用 `ipconfig` 重新查看 IPv4 地址。

## 功能

- 学生端完成 4 个环节：材料阅读、看图找证据、自然条件—影响匹配、多选题、开放题。
- 开放题采用 10 分制规则模拟 AI 评价。
- 教师端展示提交人数、平均分、各题正确率、开放题平均分、共性问题、学生个人得分。
- 支持导出 CSV。
- 提交数据保存在 `data/submissions.json`。

## 接入真实 AI

当前项目默认使用关键词和因果表达规则模拟 AI 评价。真实 AI 接口预留在 `server.js` 的 `evaluateWithRealAI(openAnswer)` 函数中。
