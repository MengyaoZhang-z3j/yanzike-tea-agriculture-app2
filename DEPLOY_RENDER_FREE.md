# 免费平台部署：Render

Render 免费 Web Service 可以运行这个课堂应用，并生成公网地址，例如：

```text
https://yanzike-tea-classroom.onrender.com
```

## 1. 准备 GitHub

1. 注册或登录 GitHub。
2. 新建一个仓库。
3. 上传本项目目录 `yanzike-tea-agriculture-app` 里的全部文件。

## 2. 在 Render 创建服务

1. 打开 Render：https://render.com
2. 注册或登录账号。
3. 选择 New → Web Service。
4. 连接刚才的 GitHub 仓库。
5. 设置：
   - Runtime：Node
   - Build Command：`npm install`
   - Start Command：`npm start`
   - Plan：Free
6. 点击 Deploy。

项目里已经包含 `render.yaml`，Render 也可以自动识别部署配置。

## 3. 设置教师口令

Render 服务页面中进入 Environment，添加或修改：

```text
TEACHER_PASSWORD=你的教师口令
```

不设置时默认口令是：

```text
tea123
```

## 4. 使用

部署完成后，Render 会给你一个公网地址。学生和教师在任意电脑、平板、手机打开该地址即可登录。

教师端：

- 选择“教师登录”
- 输入教师口令
- 查看全班统计和导出 CSV

学生端：

- 选择“学生登录”
- 填写姓名、小组
- 完成作业并提交

## 注意

免费 Web Service 适合课堂临时使用。Render 免费实例可能会休眠，首次打开可能需要等待一会儿。

当前版本的数据保存在服务端文件 `data/submissions.json`。免费平台重启或重新部署时，文件数据可能不稳定。正式长期使用建议再接入 Supabase、Render Postgres 或其他数据库。
