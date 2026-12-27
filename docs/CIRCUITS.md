[English](en/CIRCUITS.md) · **简体中文** · [返回项目首页](../README.zh-CN.md)

# 赛道与行驶方向

《巅峰对决》提供七条原创赛道、四条 F1 大奖赛布局、纽博格林北环和杭州西湖环线。13 条赛道均可正向或反向跑，共 26 种路线。游戏按赛道中心线在平面地图上的距离计算圈长，比赛用时会随走线、车速和天气变化。

## 原创赛道

想练习起步和超车，可以先跑飞翼高速环道。熟悉刹车后，试试云峰国际赛道和银杉挑战赛道的连续弯。下面四条线路在比赛设置的「原创赛道」里，离线版同样可选。

![星港的货轮和吊机、赤岩的跨线石拱、镜湖的斜拉桥与帆船](./original-circuits.webp)

| 赛道 | 单圈 | 正向跑法 | 反向跑法 |
| --- | ---: | --- | --- |
| 星港滨海赛道 | 4.470 km | 主直道跨过起终点，长约 1.18 km。沿码头跟车，接近尽头的右弯前靠左制动。内港连续直角弯要留出调整车身的空间。 | 起步后更快抵达第一个左弯，先跑市区的连续变向，再从灯塔旁驶上沿海直道。 |
| 赤岩峡谷赛道 | 3.310 km | 穿过石拱后向左，紧接着是两个方向相反、半径约 45 m 的发卡弯。进第一个发卡弯时留些速度余量，以便迅速转向。 | 先在风机下穿行，最后一段才遇到发卡弯。出弯后对准石拱，沿直道冲线。 |
| 镜湖山地赛道 | 3.918 km | 穿过湖边的斜拉桥后开始爬坡。最高处比起点高 64 m，山脊连弯之后是长下坡，留意提前变红的引导线。 | 先从木屋一侧上山，山顶连弯的进出次序对调。最后的下坡驶向湖岸，桥塔是回到主直道的路标。 |
| [极光冰湾赛道](./AURORA.md) | 4.390 km | 沿北岸绕过海冰，再爬升到 78 m 高的山脊。长下坡尽头有右急弯。晴夜能看到极光。 | 经过右边的灯塔与渔村后向左急转，爬过连续弯，从山顶下到北岸。 |

[原创路线控制点与高度表](../src/game/original-routes.ts)随游戏打包。港区起重机、货轮、峡谷风机、山屋和桥塔由程序绘制，水面与风机叶片会随比赛时间运动。

## 真实场地

| 场地 | 游戏单圈 | 正向跑法 | 路线与圈长参考 |
| --- | ---: | --- | --- |
| 🇮🇹 蒙扎国家赛车场 | 5.793 km | 主直道末端先右后左，连续过两个 Lesmo 右弯，出 Ascari 后加速，再过逐渐放宽的 Parabolica。 | [FIA 意大利站赛道图](https://www.fia.com/system/files/decision-document/2025_italian_grand_prix_-_event_notes_-_circuit_map_pit_lane_emergency_exit_map_quarantine_zone_and_red_zones.pdf#page=2) · [蒙扎弯道介绍](https://www.monzanet.it/tracciato-pista-monza/) |
| 🇬🇧 银石赛道 | 5.891 km | 先过 Abbey 和 Farm，在 The Loop 收紧线路。跑完 Copse 后接 Maggotts、Becketts 与 Chapel，沿 Hangar 直道驶入 Stowe。 | [FIA 英国站赛道图](https://www.fia.com/system/files/decision-document/2025_british_grand_prix_-_event_notes_-_circuit_map_v2.pdf#page=2) · [银石弯道图](https://www.silverstone.co.uk/sites/default/files/pdf/British%20GT%202025%20Map.pdf#page=1) |
| 🇨🇳 上海国际赛车场 | 5.451 km | 一号弯起向右越收越紧，三、四号弯反向展开。七、八号弯连续变向，十三号弯驶上后直道，提前准备十四号发夹弯。 | [FIA 中国站赛道图](https://www.fia.com/system/files/decision-document/2026_chinese_grand_prix_-_competition_notes_-_circuit_map_pit_lane_drawing_emergency_exits_map_battery_containment_area_and_red_zone.pdf#page=2) · [F1 中国站介绍](https://www.formula1.com/en/racing/2025/china/circuit) |
| 🇦🇹 红牛环赛道 | 4.326 km | 起步右转后经过二号缓弯，重刹进三号右弯。中段连续左转，末段过 Rindt 和最后一个右弯回到主直道。 | [FIA 奥地利站赛道图](https://www.fia.com/system/files/decision-document/2025_spielberg_event_-_circuit_map_-_spielberg_2025_0.pdf#page=2) · [红牛环圈长与弯名](https://www.redbullring.com/en/events-tickets/formula-1/formula-1-circuit/) |
| 🇩🇪 纽博格林北环 | 20.832 km | 从 T13 出发，穿过 Hatzenbach 连弯和 Flugplatz。越过 Fuchsröhre 谷底后向 Breidscheid 下行，随后爬坡穿过 Karussell，沿 Döttinger Höhe 长直道冲向末段。 | [纽博格林官方计时说明](https://www.nuerburgring.de/info/nuerburgring/records?locale=en) · [北环分段与公里标](https://www.doc-scholl.de/fileadmin/website/Strecken%C3%BCbersicht/Streckenplaene/Streckenskizze_NBR.pdf) · [分段驾驶参考](https://www.nordschleife-erfahren.de/streckenuebersicht/streckenverlauf/) |

## 城市系列 · 杭州

**杭州西湖环线，12.192 公里。** 顺时针沿北山街、环城西路、庆春路、延安路、解放路、南山路、杨公堤环湖。竞速时沿主线行驶，自由巡游可以驶入沿线街区。[杭州地图数据](HANGZHOU-DATA.md)记录了道路、湖岸和地形的坐标、授权与游戏化调整。

## 纽北与反向比赛

北环采用独立的 20.832 km 全圈，起终点均在 T13，不经过南侧 GP 赛道。山地路线的高低变化参考[纽博格林官方赛道史第 5 部分](https://nuerburgring.de/news/roadto100-teil-5-nordschleife-sektion-1-nordkehre-hatzenbach-hocheichen?locale=de)。游戏压缩了山路的起伏，Breidscheid 比 T13 低 153 m，经过 Hohe Acht 时已回升约 145 m。起跑区保持水平，沿途最大坡度约为 8.2%。

反向比赛保留原起终点，把同一条路线倒序行驶。弯向和上下坡随之反转，入弯引导、制动距离牌和 AI 行车计划均按新方向计算。相同车速和抓地力下，动态引导线在下坡时会更早提示刹车，上坡时则稍晚。反向属于游戏玩法。

## 游戏内的调整

五条真实场地路线按公开赛道图中的发车方向、主要弯序和相对位置手工建模。[大奖赛控制点](../src/game/grand-prix.ts)和[北环控制点](../src/game/nordschleife.ts)定义相邻直线的交点和转弯半径，[赛道生成器](../src/game/circuit.ts)用相切圆弧连接各段，再等比例缩放至参考圈长。地图、路面、物理、引导线和 AI 都读取这组采样点。运行时无需加载官方赛道图或第三方游戏模型。

竞速主线采用统一路宽，省略横向倾角和独立维修通道。杭州的支路按道路等级设置宽度。北环、镜湖、冰湾和杨公堤六桥有起伏，其他赛道均为平面。部分急弯扩大了半径，复合弯会用多段圆弧表示，以便键盘和触屏驾驶。各段距离、制动点和圈速仅适用于游戏。

## 场景与地标

场景采用自主设计的风格化模型。为方便驾驶时辨认场地，地标的位置和大小按游戏视野做了调整。外形参考了[蒙扎的看台塔](https://www.monzanet.it/media/2023/03/Monza-Hospitality.pdf#page=9)、[银石的 Wing 建筑](https://populous.com/showcases/silverstone-circuit)、[上海跨越赛道的椭圆天桥](https://tilke.de/wp-content/uploads/2025/05/2025-Tilke-Portfolio-Architecture-LQ-1.pdf#page=32)和[施皮尔贝格的钢牛与拱门](https://www.redbullring.com/en/history/)。

北环沿路设有分段金属护栏。草坡、林地和场边建筑共享[同一地形网格](../src/game/terrain.ts)。游戏按两名玩家各自的位置加载周边路段和地形，附近的平行路段也会显示。

## 验证

`pnpm test` 校验圈长、正反方向、坡度、发车直道、地形净空、非相邻路段间距、引导线与车辆物理模型的配合，并让混合车组在阵雨中套圈。

以下两种车阵测试都让玩家车辆停在起跑区，检查 AI 能否绕开静止车辆并逐圈完赛。

| 命令 | 车阵与天气 | 赛程 |
| --- | --- | --- |
| `pnpm test:field --quick` | 单人 Mustang 搭配 5 辆 AI，双人 M4 和方程式赛车搭配 4 辆 AI。覆盖晴、雨、雪、阵雨。 | 26 条路线 × 3 档难度 × 4 种天气 × 2 个车阵，共 624 场，每场 3 圈。 |
| `pnpm test:field clear` | 单人任选一辆车，搭配 1、3 或 5 辆 AI。双人遍历所有车型组合，搭配 2 或 4 辆 AI。可把 `clear` 换成 `rain`、`snow` 或 `showers`。 | 遍历全部路线、三档难度及 3 圈和 5 圈赛程。若车库有 N 款车，每种天气共 156 × (3N + 2N²) 场。 |
