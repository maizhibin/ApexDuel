[English](en/CIRCUITS.md) · **简体中文** · [返回项目首页](../README.zh-CN.md)

# 赛道与行驶方向

《巅峰对决》提供七条原创赛道、四条 F1 大奖赛布局、纽博格林北环和杭州西湖环线。13 条赛道均可正向或反向跑，共 26 种路线。四条大奖赛路线和纽北按三维中心线计算圈长，其余路线采用平面中心线长度，比赛用时会随走线、车速和天气变化。

## 原创赛道

想练习起步和超车，可以先跑飞翼高速环道。熟悉刹车后，试试云峰国际赛道和银杉挑战赛道的连续弯。七条原创赛道都可以离线游玩，表中的高差按一圈内赛道中心线的最高点和最低点计算。

**飞翼的四个弯外高内低。** 正向依次向右倾斜 18°、14°、15°、18°，反向时内侧换到左边。横向宽度为 15.6 m 的柏油路面，两侧最大落差约 5.07 m。倾角在进弯时逐渐增大，出弯后回平。弯中可以保持更高的速度，驶向直道时要顺势回正方向。

![飞翼一号弯，外侧护墙抬高，赛车向内侧倾斜](skywing-banking.webp)

飞翼外侧看台上的 T1 到 T4 按行驶方向编号。跑云峰时，山脊上的双穹顶天文台提示坡顶将至。跑银杉时，可以用跨过赛道的缆车索道定位林间弯道。

七条原创赛道的制动距离牌都挂在围网内侧。白牌标出较远的距离，黄牌表示距弯道还有 50 米。跨越起终点的直道也连续标示距离，雨雪天可提前选好刹车点。

| 赛道 | 单圈 | 高差 | 正向跑法 | 反向跑法 |
| --- | ---: | ---: | --- | --- |
| 云峰国际赛道 | 2.132 km | 30 m | 从一号弯开始上坡，在第三个右弯越过坡顶，提前准备下坡的左弯。 | 先经过低洼段，爬到全圈最高点后沿长下坡返回起点。 |
| 飞翼高速环道 | 1.391 km | 14 m | 一号弯倾角大，第二弯出口接近最高点。越过坡顶后沿连续右弯下行。 | 先沿大倾角左弯上坡，过最高点后下行，末弯半径最小。 |
| 银杉挑战赛道 | 2.288 km | 40 m | 两段爬坡之间有一处短下坡。约 1.14 km 处越过最高点，留意随后的左弯。 | 先爬过两个坡顶，再沿陡坡下行，进连续弯前留足制动距离。 |
| 星港滨海赛道 | 4.470 km | 18 m | 主直道跨过起终点，长约 1.18 km。沿码头跟车，接近尽头的右弯前靠左制动。离开平坦的码头后向内陆爬升，再下坡进入内港连续弯。 | 起步后更快抵达第一个左弯，先跑市区的连续变向，再从灯塔旁驶上沿海直道。 |
| 赤岩峡谷赛道 | 3.310 km | 58 m | 穿过石拱后向左，紧接着是两个方向相反、半径约 45 m 的发卡弯。沿发卡弯爬上风机所在的山脊，长下坡后还有一次短爬升。 | 先在风机下穿行，最后一段才遇到发卡弯。出弯后对准石拱，沿直道冲线。 |
| 镜湖山地赛道 | 3.918 km | 64 m | 穿过湖边的斜拉桥后开始爬坡。最高处比起点高 64 m，山脊连弯之后是长下坡，留意提前变红的引导线。 | 先从木屋一侧上山，山顶连弯的进出次序对调。最后的下坡驶向湖岸，桥塔是回到主直道的路标。 |
| [极光冰湾赛道](./AURORA.md) | 4.390 km | 78 m | 沿北岸绕过海冰，再爬升到 78 m 高的山脊。长下坡尽头有右急弯。晴夜能看到极光。 | 经过右边的灯塔与渔村后向左急转，爬过连续弯，从山顶下到北岸。 |

[原创路线控制点与高度表](../src/game/original-routes.ts)随游戏打包。港区起重机、货轮、峡谷风机、山屋和桥塔由程序绘制，水面与风机叶片会随比赛时间运动。

![星港的货轮和吊机、赤岩的跨线石拱、镜湖的斜拉桥与帆船](./original-circuits.webp)

## 真实场地

| 场地 | 游戏单圈 | 正向跑法 | 路线与圈长参考 |
| --- | ---: | --- | --- |
| 🇮🇹 蒙扎国家赛车场 | 5.793 km | 主直道末端先右后左，连续过两个 Lesmo 右弯，出 Ascari 后加速，再过逐渐放宽的 Parabolica。 | [FIA 意大利站赛道图](https://www.fia.com/system/files/decision-document/2026_italian_grand_prix_-_competition_notes_-_circuit_map_pit_lane_drawing_emergency_exits_map_and_red_zone.pdf#page=2) · [蒙扎弯道介绍](https://www.monzanet.it/tracciato-pista-monza/) |
| 🇬🇧 银石赛道 | 5.891 km | 先过 Abbey 和 Farm，在 The Loop 收紧线路。跑完 Copse 后接 Maggotts、Becketts 与 Chapel，沿 Hangar 直道驶入 Stowe。 | [FIA 英国站赛道图](https://www.fia.com/system/files/decision-document/2026_british_grand_prix_-_competition_notes_-_circuit_map_pit_lane_drawing_emergency_exits_map_and_red_zone.pdf#page=2) · [银石弯道图](https://www.silverstone.co.uk/sites/default/files/pdf/British%20GT%202025%20Map.pdf#page=1) |
| 🇨🇳 上海国际赛车场 | 5.451 km | 一号弯起向右越收越紧，三、四号弯反向展开。七、八号弯连续变向，十三号弯驶上后直道，提前准备十四号发夹弯。 | [FIA 中国站赛道图](https://www.fia.com/system/files/decision-document/2026_chinese_grand_prix_-_competition_notes_-_circuit_map_pit_lane_drawing_emergency_exits_map_battery_containment_area_and_red_zone.pdf#page=2) · [F1 中国站介绍](https://www.formula1.com/en/racing/2026/china) |
| 🇦🇹 红牛环赛道 | 4.326 km | 起步右转后经过二号缓弯，重刹进三号右弯。中段连续左转，末段过 Rindt 和最后一个右弯回到主直道。 | [FIA 奥地利站赛道图](https://www.fia.com/system/files/decision-document/2026_austrian_grand_prix_-_competition_notes_-_circuit_map_pit_lane_drawing_emergency_exits_map_and_red_zone.pdf#page=2) · [红牛环圈长与弯名](https://www.redbullring.com/en/events-tickets/formula-1/formula-1-circuit/) |
| 🇩🇪 纽博格林北环 | 20.832 km | 从 T13 出发，穿过 Hatzenbach 连弯和 Flugplatz。越过 Fuchsröhre 谷底后向 Breidscheid 下行，随后爬坡穿过 Karussell，沿 Döttinger Höhe 长直道冲向末段。 | [纽博格林官方计时说明](https://www.nuerburgring.de/info/nuerburgring/records?locale=en) · [北环分段与公里标](https://www.doc-scholl.de/fileadmin/website/Strecken%C3%BCbersicht/Streckenplaene/Streckenskizze_NBR.pdf) · [分段驾驶参考](https://www.nordschleife-erfahren.de/streckenuebersicht/streckenverlauf/) |

## 城市系列 · 杭州

**杭州西湖环线，12.192 公里。** 顺时针沿北山街、环城西路、庆春路、延安路、解放路、南山路、杨公堤环湖。竞速时沿主线行驶，自由巡游可以驶入沿线街区。[杭州地图数据](HANGZHOU-DATA.md)记录了道路、湖岸和地形的坐标、授权与游戏化调整。

## 纽北与反向比赛

北环从 T13 出发，跑完独立的 20.832 km 全圈回到 T13。路面从起跑区爬升至全圈最高点，随后经过 Fuchsröhre 的下坡和压缩段，下探至 Breidscheid，再向 Hohe Acht 回升。最高点和最低点相差约 293 m。[纽北路书与数据说明](NORDSCHLEIFE.md)列出主要弯道的位置、高度变化和建模取舍。

反向比赛保留原起终点，把同一条路线倒序行驶。弯向和上下坡随之反转，入弯引导、制动距离牌和 AI 行车计划均按新方向计算。相同车速和抓地力下，动态引导线在下坡时会更早提示刹车，上坡时则稍晚。反向属于游戏玩法。

## 游戏内的调整

[四站大奖赛路书](GRAND-PRIX.md)列出了各站高差、主要弯道和两处分段线。[三维中心线](../src/game/survey.ts)以 OpenStreetMap 坐标为基础，欧洲三站采用测绘地形，上海按工程资料和赛会数据拟合。反向比赛按相反顺序通过同一组分段线。[纽北](../src/game/nordschleife.ts)使用相同的路面采样方法。小地图、路面、物理、引导线和 AI 共用这些采样点。

纽北有变化的路宽、纵坡和横坡，两个回环的内侧混凝土槽有独立的倾斜角度。蒙扎、上海和红牛环按路段调整路宽，银石按平均宽度 15 m 处理。杭州支路按道路等级设置宽度。七条原创赛道和杨公堤六桥都有起伏。游戏省略独立维修通道，部分赛道调整了急弯半径，以便键盘和触屏驾驶。制动点和圈速仅适用于游戏。

## 场景与地标

场景采用自主设计的风格化模型。为方便驾驶时辨认场地，地标的位置和大小按游戏视野做了调整。外形参考了[蒙扎的看台塔](https://www.monzanet.it/media/2023/03/Monza-Hospitality.pdf#page=9)、[银石的 Wing 建筑](https://populous.com/showcases/silverstone-circuit)、[上海跨越赛道的椭圆天桥](https://tilke.de/wp-content/uploads/2025/05/2025-Tilke-Portfolio-Architecture-LQ-1.pdf#page=32)和[施皮尔贝格的钢牛与拱门](https://www.redbullring.com/en/history/)。

纽北的 35 处弯段预告和整公里标牌按行驶方向放置。护栏在 Aremberg 等弯道外向后退，让出砂石缓冲区。草坡、树林和场边建筑共享[地形网格](../src/game/terrain.ts)。游戏按两名玩家各自的位置加载周边路段和地形，附近的平行路段也会显示。

## 验证

`pnpm test` 校验圈长、正反方向、坡度、发车直道、地形净空、非相邻路段间距、引导线与车辆物理模型的配合，并让混合车组在阵雨中套圈。

以下两种车阵测试都让玩家车辆停在起跑区，检查 AI 能否绕开静止车辆并逐圈完赛。

| 命令 | 车阵与天气 | 赛程 |
| --- | --- | --- |
| `pnpm test:field --quick` | 单人 Mustang 搭配 5 辆 AI，双人 M4 和方程式赛车搭配 4 辆 AI。覆盖晴、雨、雪、阵雨。 | 26 条路线 × 4 档难度 × 4 种天气 × 2 个车阵，共 832 场，每场 3 圈。 |
| `pnpm test:field clear` | 单人任选一辆车，搭配 1、3 或 5 辆 AI。双人遍历所有车型组合，搭配 2 或 4 辆 AI。可把 `clear` 换成 `rain`、`snow` 或 `showers`。 | 遍历全部路线、四档难度及 3 圈和 5 圈赛程。若车库有 N 款车，每种天气共 208 × (3N + 2N²) 场。 |
