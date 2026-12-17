# MENTA 全量训练监控

面向 MENTA-V3 跨窗事件自监督预训练的只读看板。页面每 3 秒刷新，支持暂停、曲线查看、按来源筛选项目以及导出 CSV。暂停刷新只影响当前页面。

| 页面 | 主要内容 |
| --- | --- |
| 训练总览 | 当前轮次、五轮累计进度、吞吐量、预计完成时间、异常提醒 |
| 学习质量 | 局部掩码、跨窗预测、错序对比、学习率和梯度范数 |
| 数据覆盖 | 两个数据源的采样次数、七窗与单窗分布、项目进度 |
| 四卡监控 | GPU 利用率、显存、温度、功耗、时钟、PCIe 及主机资源 |
| 验证与断点 | 固定验证集曲线、验证历史、最近保存时间与最佳损失 |

错序胜率表示真实排列得分超过错误排列的比例，不能据此推断工件 NG 检出率。跨轮累计访问次数会重复计入同一录音。显卡遥测反映整张卡的负载，包含其他进程。

## 部署环境

使用 Linux、Python 3.10 或更高版本、NVIDIA 驱动和 `/usr/bin/nvidia-smi`。Web 服务只依赖 Python 标准库和浏览器原生 JavaScript。一次性生成采样统计时需要 NumPy。仓库只包含看板代码，运行时需要已有的训练输出。

服务默认仅监听回环地址，不含登录鉴权。需要远程查看时，建议配合 SSH 转发或带身份验证的内网反向代理。不要直接暴露到公网。实时接口包含训练计划、项目标识和主机指标。

## 快速验证

在有权读取训练输出与采样表的机器上执行。将训练目录替换为实际路径。

```bash
export MENTA_RUN_DIR=/srv/training/current
export MENTA_STATE_DIR="$(mktemp -d)"
python3 build_visits.py "$MENTA_RUN_DIR"
python3 mon.py
```

访问 [本地看板](http://127.0.0.1:18792/)。服务启动后需要等待首次采集。若只想读取最新指标，可在另一个终端执行以下命令。

```bash
curl -fsS 'http://127.0.0.1:18792/api/live?step=999999&since=9999999999' | python3 -m json.tool
```

## 使用 systemd

先按上述步骤生成 `visits.json`。部署主机需要有专用的低权限用户 `trainmon` 和同名组。该用户需要能遍历训练目录、读取下表中的运行记录及访问显卡遥测。无需授予它读取原始录音、模型权重或私有采样表的权限。

```bash
sudo install -d -m 0755 /opt/menta-event-board
sudo install -m 0644 mon.py main.js index.html style.css visits.json /opt/menta-event-board/
sudo install -m 0644 menta-event-board.service /etc/systemd/system/
sudo install -m 0600 board.env.example /etc/menta-event-board.env
sudoedit /etc/menta-event-board.env
sudo systemctl daemon-reload
sudo systemctl enable --now menta-event-board
sudo journalctl -u menta-event-board -n 30 --no-pager
```

修改 `MENTA_RUN_DIR` 指向训练输出目录，按需调整 `MENTA_BIND`、`MENTA_PORT` 和 `MENTA_DATA_DISK`。systemd 自动创建 `/var/lib/menta-event-board` 保存系统遥测。更新采样计划后需要重新生成统计文件并重启看板。

## 运行文件

| 位置 | 用途 |
| --- | --- |
| 训练目录下的 `plan5.json` | 五轮总步数、每轮步数、长短录音数量和各项目配额 |
| `progress.json`、`monitor.jsonl` | 最新步数、累计计数和训练曲线 |
| `monitor-run.json`、`runtime.json` | 配置、进程号和参数量 |
| `checkpoint.json`、`history.json` | 检查点摘要和验证历史 |
| `stream5.json`、`train.done`、`failed.json` | 预取进度与完成或失败标志 |
| 训练目录下的 `private/schedule5.npy` | 仅生成统计时读取，维度为步骤、卡、样本和字段，最后一个字段值为 7 时计为七窗 |
| 看板目录下的 `visits.json` | 单轮每一步的七窗累计数，含步数 0。生成器会核对各轮的长短窗分布 |
| 看板目录下可选的 `names.json` | 项目标识到显示名的映射，缺省时直接使用标识 |

当前前端沿用五轮版现场布局，假定四张 RTX 3090、全局批量 64、固定 256 条验证录音，前 13 个项目分组来自历史库。更换训练任务时应核对这些显示项和日志结构。仓库不包含现场数据、项目名称映射、模型参数、训练脚本或登录凭据。

## 模型关注度

新增 #focus 页，数据由独立 CPU 进程按检查点生成。仅在可信的 MENTA-V3 事件训练环境中运行。probe.py 依赖训练侧的 network.py、指定结构的检查点以及训练环境中的 NumPy 和 PyTorch。模型类、权重、固定验证录音、项目映射均不在本仓库。当前版本按 256 条固定验证录音、每条七窗、每窗四格设计。

将 probe.py 放在训练目录，在该目录运行 python -u probe.py。首次运行会计算冻结特征并缓存在 private 目录，以后每 12 秒检查是否有新断点。可用 --once 单次执行。输出 focus.json 由看板读取，包含聚合统计和少量固定样本降采样谱图，需要限制内网访问。分析进程需要在受信环境中读取检查点，Web 服务不需要模型文件权限。

- 跨窗注意力为真实序列的三层、四头注意力矩阵，每一行归一化。页面可切换层、头和项目。
- 遮挡实验对每个局部格使用模型学到的掩码，重新计算正序分数与四个固定错序平均分数之差。橙色代表遮挡使优势下降，蓝色代表优势上升。默认模式展示平均绝对变化。
- 四组错序均保留中心窗、将第二窗移至开头。该诊断与训练验证的抽样方式及计算精度不同，不能直接当作 NG 定位或检测效果。单条谱图下的 28 个色块表示时间敏感度，没有逐频率归因。
- 数据覆盖页展示每个来源组按轮累计的采样进度。验证损失热力图按指标行分别定标。
