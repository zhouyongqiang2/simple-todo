# 待办清单

一个零依赖的本地待办清单：原生 Node.js 起后台，单文件 HTML 做前台，数据存 JSON。

![前台](preview.png)

## 功能

- 任务增删改：优先级（高 / 中 / 低）、截止日期、分类
- 按日期分组：逾期 / 今天 / 明天 / 以后 / 无日期 / 已完成，组内按优先级排序
- 筛选：状态（全部 / 未完成 / 已完成）、优先级多选、分类、关键词搜索
- 行内编辑：改文字、优先级、日期、分类，保存或取消
- 自定义分类：预设工作 / 生活 / 学习 / 其他，可自行新增
- 后台 `/admin`：指标卡、近 7 天新增/完成柱状图、分类占比、组合筛选、批量操作

| 前台 | 手机 | 后台 |
| --- | --- | --- |
| ![前台](preview.png) | ![手机](preview-mobile.png) | ![后台](preview-admin.png) |

更多截图：[优先级筛选](preview-filter.png) · [行内编辑](preview-edit.png)

## 运行

需要 Node.js 18 及以上，不用 `npm install`，没有任何第三方依赖。

```bash
node server.js
```

Windows 上也可以直接双击 `启动.cmd`，会自动打开浏览器。

启动后：

- 前台 http://127.0.0.1:3000
- 后台 http://127.0.0.1:3000/admin
- 手机连同一个 Wi-Fi，访问控制台打印的局域网地址即可

默认端口 3000，可用环境变量改：`PORT=8080 node server.js`。

## 接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/todos` | 返回全部任务和分类 |
| POST | `/api/todos` | 新建任务 |
| PATCH | `/api/todos/:id` | 修改文字 / 完成状态 / 优先级 / 日期 / 分类 |
| DELETE | `/api/todos/:id` | 删除任务 |
| GET | `/api/categories` | 分类列表 |
| POST | `/api/categories` | 新增分类 |
| DELETE | `/api/categories/:name` | 删除分类（相关任务改为未分类） |

## 数据

所有数据存在根目录的 `data.json`：

```json
{
  "todos": [
    {
      "id": "uuid",
      "text": "把项目周报写完发出去",
      "done": false,
      "priority": "high",
      "dueDate": "2026-12-14",
      "category": "工作",
      "createdAt": 1765000000000,
      "completedAt": null
    }
  ],
  "categories": [
    { "name": "工作", "color": "#0a84ff" }
  ]
}
```

`data.json` 已加入 `.gitignore`，不随仓库提交；首次运行会自动生成 4 条演示数据。

## 目录

```
.
├── server.js          # 后台：HTTP 服务 + 接口 + JSON 存储
├── public
│   ├── index.html     # 前台页面（样式和脚本内联）
│   └── admin.html     # 后台管理页
├── 启动.cmd           # Windows 一键启动
└── data.json          # 运行时生成，不入库
```