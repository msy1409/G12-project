# 04 · MySQL 数据持久化复核（容器 / Pod 重建后数据仍在）

- **采集时间**：2026-12-13
- **采集环境**：k3s v1.28.2+k3s1 单节点兜底环境（namespace `enterprise-g12`）；Compose 侧持久化口径见 `compose.yaml` 具名卷声明。
- **验证目的**：证明 MySQL 数据不随应用容器 / Pod 的重建而丢失，数据落在持久化卷上。

## 1. 持久化设计

| 环境 | 持久化对象 | 挂载点 | 声明位置 |
| --- | --- | --- | --- |
| Docker Compose | 具名卷 `g12-mysql-data` | `/var/lib/mysql` | `compose.yaml` 顶层 `volumes` 与 `mysql.volumes` |
| k3s | PVC `g12-mysql-pvc`（绑定 PV `g12-mysql-pv`，5Gi，RWO） | `/var/lib/mysql` | `k8s/04-pv-pvc.yaml`、`k8s/05-mysql.yaml` |

两个环境的 MySQL 数据目录都是 `/var/lib/mysql`，卷独立于容器生命周期存在；容器 / Pod 删除重建后，卷内数据自动挂回。

## 2. 复核操作（k3s 兜底实证）

```bash
# 记录重建前各表行数（库 ctts_g12）
kubectl exec g12-mysql-5dbdfc88c-c84g9 -n enterprise-g12 -- \
  sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" ctts_g12 -e "<六张表 COUNT(*)>"'

# 删除 MySQL Pod，Deployment 按 Recreate 策略拉起新 Pod，挂载同一 PVC
kubectl delete pod g12-mysql-5dbdfc88c-c84g9 -n enterprise-g12

# 新 Pod Ready 后再次复核各表行数
kubectl exec g12-mysql-5dbdfc88c-z9p7h -n enterprise-g12 -- \
  sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" ctts_g12 -e "<六张表 COUNT(*)>"'
```

## 3. 复核结果

| 表名 | 重建前行数 | 重建后行数 | 一致 |
| --- | ---: | ---: | --- |
| `sys_department` | 10 | 10 | ✅ |
| `sys_user` | 12 | 12 | ✅ |
| `visitor_apply` | 33 | 33 | ✅ |
| `visitor_record` | 21 | 21 | ✅ |
| `apply_process_record` | 122 | 122 | ✅ |
| `biz_status_change_log` | 122 | 122 | ✅ |

新 Pod `g12-mysql-5dbdfc88c-z9p7h` 重建就绪后，六张表行数与重建前完全一致，数据未丢失。

## 4. 结论

- Compose 具名卷与 k3s PVC 都将 MySQL 数据目录与容器生命周期解耦；删除并重建 MySQL 容器 / Pod 后，历史数据保留。
- 命令输出与行数对照见同目录 `04-mysql-persist.png`。
- 说明：本次重建实证在 k3s 兜底环境完成；本机不具备 Docker Compose 重跑条件，Compose 侧以 `compose.yaml` 具名卷声明为准。
