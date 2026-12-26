[English](en/VEHICLES.md) · **简体中文** · [返回项目首页](../README.zh-CN.md)

# 车库与驾驶调校

在发车区点车名打开车库。单人模式设置 P1，双人分屏时点各自的车名，P1 和 P2 可以开同款赛车、用不同涂装和轮胎。

1. **选车**　从 14 辆 GT、2 辆耐力原型车和 1 辆方程式中挑选。拖动预览画面旋转赛车，也可以用 Tab 将焦点移到画面上，再按左右方向键。
2. **涂装**　选车漆和图案，旋转赛车查看车头、车侧和尾翼。
3. **轮胎与调校**　按天气选胎，调整灯光、车速和前轮转角。车库会根据车型、轮胎和发车时的路面重新计算性能条，条越长代表该项表现越好。

可以在三个页面间来回切换，最后点一次「确认选车」「确认涂装」或「确认调校」，一起应用本次修改。点关闭按钮或按 Esc 放弃修改。浏览器允许本地存储时会记住两位玩家各自的车型、涂装和调校，以及共用的天气和时段。

![车库中的 Mercedes-AMG GT3](garage.webp)

## 选车建议

![《巅峰对决》17 辆赛车和涂装实机预览](lineup.webp)

第一次跑陌生赛道可以从 BMW M4 开始。想试试不同的跑法，可以用 Mustang 挑战蒙扎的长直道，或者用 Huracán 在银石练习连续变向。

![四款 APEX 原创赛车的车库实景，Lyra GT、Vela GT、Orion P1 与 Nova P1](apex-four.webp)

**APEX 原创赛车**　长车头、四圆灯的 Lyra GT 适合在直道末端重刹，短轴距的 Vela GT 则更容易在连续弯快速变向。两辆七挡耐力原型车的座舱更低。Orion P1 的驾驶席略偏左，长尾车身利于直道加速。Nova P1 采用中置驾驶席，前轮拱左右对称，适合在高速弯贴近弯心。

单人比赛自动匹配同组对手。选择耐力原型车时，第一位对手开另一款原型车，随后两款交替发车。双人比赛可以混合组别，每排 AI 分别跟随左右两位玩家的组别。

| 车型 | 极速 | 0–100 km/h | 100–0 km/h | 过弯 | 游戏中的驾驶特点 |
| --- | ---: | ---: | ---: | ---: | --- |
| BMW M4 GT3 EVO | 286 km/h | 3.04 秒 | 22.1 米 | 1.93 g | 转向平稳，适合熟悉入弯点和走线 |
| Mercedes-AMG GT3 | 292 km/h | 2.95 秒 | 22.9 米 | 1.86 g | 直道追车有力，遇到急弯要提早制动 |
| Lamborghini Huracán GT3 EVO2 | 284 km/h | 2.81 秒 | 21.3 米 | 2.02 g | GT 组刹停距离最短，适合连续弯 |
| Porsche 911 GT3 R | 285 km/h | 2.66 秒 | 21.8 米 | 1.96 g | GT 组起步最快，适合抢发车位置 |
| APEX Formula 01 | 315 km/h | 2.17 秒 | 16.7 米 | 2.61 g | 七挡，高速下压力大，适合同组竞速 |
| Ferrari 296 GT3 | 286 km/h | 2.75 秒 | 21.4 米 | 2.00 g | 灵活且制动强，适合紧凑的左右组合弯 |
| McLaren 720S GT3 EVO | 289 km/h | 2.77 秒 | 21.7 米 | 1.99 g | 高速抓地力强，适合长弧弯接直道 |
| Audi R8 LMS GT3 | 285 km/h | 2.84 秒 | 21.6 米 | 1.98 g | 转向响应快，适合贴近弯心再加速 |
| Nissan GT-R NISMO GT3 | 288 km/h | 3.01 秒 | 21.7 米 | 1.96 g | 制动稳定，适合长直道尽头的重刹弯 |
| Corvette Z06 GT3.R | 287 km/h | 2.70 秒 | 22.0 米 | 1.94 g | 低速加速快，适合发夹弯出弯抢位 |
| Aston Martin Vantage GT3 | 288 km/h | 2.94 秒 | 21.7 米 | 1.97 g | 制动和过弯均衡，适合快慢弯交替的赛道 |
| Ford Mustang GT3 | 296 km/h | 3.06 秒 | 23.2 米 | 1.83 g | GT 组极速最高，长直道有优势，刹车需留足距离 |
| Lexus RC F GT3 | 290 km/h | 3.03 秒 | 22.1 米 | 1.93 g | 转向平顺，适合在中高速弯保持稳定走线 |
| APEX Lyra GT | 294 km/h | 2.89 秒 | 21.5 米 | 1.98 g | 长轴距、前中置 V8，重刹后转向平稳 |
| APEX Vela GT | 282 km/h | 2.72 秒 | 21.5 米 | 2.00 g | 短轴距、转向灵敏，适合连续左右弯 |
| APEX Orion P1 | 320 km/h | 2.44 秒 | 19.5 米 | 2.21 g | 默认极速最高，适合在长直道借尾流超车 |
| APEX Nova P1 | 306 km/h | 2.30 秒 | 18.7 米 | 2.32 g | 比 Orion 起步更快、制动更短，适合高速弯 |

这些数据来自[游戏车库的性能测试](../src/game/garage.ts)，条件为晴天、竞速光头胎和默认调校。极速是默认车速上限，过弯是 100 km/h 时的理论横向抓地力。直线测试采用云峰国际赛道发车直道的路面和方向，没有前车尾流，模拟步长为 1/120 秒。起步从静止全油门计到首次达到 100 km/h，不含倒计时。刹停距离单独从 100 km/h 全力制动至停车。若将最高车速调到 100 km/h 以下，车库会改用 80 km/h 测试。

## 车漆与涂装

每款赛车都有 **12 套预设车漆和 6 种图案**，可搭配出 72 种基础组合。再点主色、强调色或车号，就能[自定义车漆和 01–99 车号](LIVERY.md)。支持拖动色相、饱和度和明度，也可输入十六进制色值。外观不影响圈速。重置调校会保留车型和整套涂装，恢复出厂涂装也会保留轮胎与驾驶辅助。

![双人自定义涂装，71 号 BMW M4 与 08 号 APEX Nova 同场](custom-liveries.webp)

车漆有烈焰红、极光蓝、珍珠白、青柠绿、熔岩橙、电光紫、竞速黄、曜石黑、孔雀青、玫瑰粉、英伦绿和钛空银。分屏对决时，可以让两位玩家用同款赛车、同一图案，只换成对比鲜明的颜色。

| 图案 | 车身效果 |
| --- | --- |
| 车队 | 车队徽记和细线拉花 |
| 双纵带 | 两道宽条纹纵贯车身，珍珠白和竞速黄搭配深色条纹 |
| 破风 | 深色斜切色块配亮色描边 |
| 方格旗 | 黑白相间的冲线旗格纹 |
| 闪电 | 亮色折线从车头延伸至车尾 |
| 素色 | 保留赛车编号，突出车漆本色 |

比赛中点视角按钮，或按 C（P1）和 M（P2），依次切换跟车、车内、前车窗、前保险杠。按住 Shift 再按对应按键可反向切换。跟车时能看清车尾和尾翼，前车窗视角能同时看到车头图案和前方走线。

## 轮胎与调校

「自动选胎」根据发车天气选择轮胎，晴天用竞速光头胎，阵雨用加速纹路胎，雨天用全雨胎，雪天用雪地胎。也可以手动挑选。拖动赛车可查看胎面和灯光，拉动转角滑块能看到前轮打满方向的样子。

![BMW M4 的全雨胎、自动头灯、最高车速、最低巡航和前轮转角](tuning.webp)

想看轮胎空转会损失多少时间，可以在雪地给自动挡 BMW M4 换上漂移光头胎，关闭 TCS。车库会按实际达速时间显示 [0–100 km/h 用时 33.83 秒](garage-snow.webp)。换回雪地胎并开启 TCS，同样的测试只需 4.88 秒。这些都是游戏内测量值。若模拟达到安全时限仍未完成，车库会显示「未达速」或「未刹停」。

下表用同一辆 BMW M4 从 120 km/h 直线全力制动至停车，测试条件与上表相同。数值为游戏内的刹停距离，单位为米。

| 轮胎 | 干地 | 雨地 | 雪地 | 建议 |
| --- | ---: | ---: | ---: | --- |
| 竞速光头胎 | 30.9 | 62.1 | 98.2 | 干地抓地力强，适合追求圈速 |
| 漂移光头胎 | 34.9 | 67.3 | 104.6 | 转向时给油更容易让车尾滑动 |
| 加速纹路胎 | 32.6 | 42.9 | 68.6 | 适合起步和阵雨。干地加速到 100 km/h 用时 2.83 秒 |
| 全雨胎 | 36.5 | 35.7 | 60.9 | 雨天制动和转向更稳 |
| 雪地胎 | 39.7 | 44.7 | 45.0 | 雪地优先，入弯前仍需提早刹车 |

- **最高车速**　可调范围为 80–360 km/h，默认使用所选车型的极速。调高上限会配套调整动力和换挡速度，能否达到上限还取决于路面和直道长度。
- **最低巡航**　设为 0 时关闭，最高可设为 150 km/h，且至少比最高车速低 5 km/h。开启后起步仍需踩油门，松开油门会维持设定的最低车速。刹车解除巡航，继续按住可以停车和倒车。
- **前轮转角**　可调范围为 20°–40°，默认 32°。小半径弯道可以适当调大。内侧前轮比外侧转得更多，高速时会减小转向幅度以保持稳定。
- **头灯**　可选自动、常亮或关闭。夜晚自动开灯，白天也会根据降水和积水开灯。按 H 或 J 可以手动切换，暂停后可重新选择自动。

## 过弯和超车

- 油门、制动和转向共用轮胎抓地力。入弯前先在直道刹车，开始转向时释放刹车。全力制动时同时打方向会让车头更难转进弯心。
- 转弯时载荷移向外侧轮胎，外侧增加的抓地力补不回内侧损失的部分。随着横向加速度增加，留给加速和刹车的余量会逐渐变小。松油滑行时仍有发动机制动，轻扣 LT 可以平顺地增加制动力。
- 手柄转向随车速调整。高速时小幅推杆更细，反打和松开摇杆时回正更快。车库里的前轮转角仍然决定低速转向上限。[操控设置](gamepad.webp)里的灵敏度调整摇杆响应。
- 直道上对准前车尾部，出现「尾流跟车」时风阻会减小。接近前车后留出横向空间再变线，切出时还能带着已有的速度继续加速。
- 轮胎压上草地会损失抓地力，多只车轮出界的惩罚更明显。方向松开后会有回正辅助。擦撞护栏会损失速度，偏心碰撞会让车身偏转。
- AI 用赛道曲率规划制动点和速度，根据前车和相邻赛车留出的空间选择线路。难度影响起步反应、加速、制动点和弯速。AI 与玩家使用相同的轮胎、空气动力、路面和碰撞模型。

## 车型资料

车身、尾翼、轮毂、灯组、驾驶舱和涂装由本项目用 Three.js 建模。下表中的 12 款 GT3 参考实车轮廓，APEX 系列为游戏原创设计。内饰针对游戏视野和屏幕尺寸设计。仪表和引擎音效共用模拟转速。车重、动力、转速上限、换挡阈值、轮胎和空气动力等参数为游戏调校，仅适用于游戏内比较。游戏保留键盘转向辅助和车身偏转限制，采用简化的前后轴轮胎模型。

| 车厂资料 | 建模和音色参考 |
| --- | --- |
| [BMW M Motorsport · M4 GT3 EVO](https://www.bmw-m.com/en/fastlane/motorsport/race-cars/bmw-m4-gt3-evo.html) | 车身比例、双肾格栅、涡轮增压直列六缸 |
| [Mercedes-AMG Customer Racing · GT3](https://customerracing.mercedes-amg.com/en/mercedes-amg-gt3) | 长车头、竖条格栅、自然吸气 V8 |
| [Lamborghini Squadra Corse · Huracán GT3 EVO2](https://www.lamborghini.com/en-en/motorsport/motorsport-models/heritage) | 楔形车身、进气口、扩散器、自然吸气 V10 |
| [Porsche Motorsport · 911 GT3 R](https://newsroom.porsche.com/en_AU/2022/motorsports/porsche-911-gt3-r-generation-992-customer-racing-car-premiere-29225.html) | 圆形大灯、后置六缸与车尾轮廓 |
| [Ferrari · 296 GT3 发布资料，第 8 页](https://www.ferrari.com/content/dam/ferrari-fcom/old/pdf/2022_08_0220-20Ferrari20Q220202220Results20Press20Release.pdf#page=8) | 涡轮增压 V6 |
| [McLaren Customer Racing · 720S GT3 EVO](https://www.mclaren.com/cars/uk_en/customer-racing) | 低车头、灯组开口与侧进气口 |
| [Audi Sport · R8 LMS GT3 技术资料](https://www.audi-mediacenter.com/en/audi-r8-lms-gt3-2020-12821/download#page=8) | 中置 V10 与车身比例 |
| [NISMO Customer Racing · GT-R NISMO GT3](https://www.nismo.co.jp/en/products/customerracing/racingcar.html) | 宽车身、四圆尾灯、[双涡轮 V6](https://www.nismo.co.jp/en/products/customerracing/engine.html) |
| [Chevrolet Corvette Racing · Z06 GT3.R](https://www.chevrolet.com/motorsports/corvette-racing) | 中置发动机布局、车头与侧进气口 |
| [Aston Martin Racing · Vantage GT3](https://media.astonmartin.com/state-of-the-art-aston-martin-vantage-gt3-spearheads-new-era-in-top-flight-gt-racing/?lang=eng&view=cp) | 宽格栅、长车头、双涡轮 V8 |
| [Ford Racing · Mustang GT3](https://www.fordracing.com/motorsport/sports-car-racing/mustang-gt3) | 长车头、三段灯组、自然吸气 V8 |
| [Toyota Gazoo Racing · Lexus RC F GT3](https://toyotagazooracing.com/gt3/lexusrcfgt3/) | 纺锤形格栅、车身比例、V8 |

[车型参数](../src/game/vehicles.ts) · [GT 车身轮廓](../src/render/gt-shapes.ts) · [原型车轮廓](../src/render/prototype-body.ts) · [车漆与涂装](../src/game/livery.ts) · [天气与调校](../src/game/setup.ts) · [轮胎与车身动力学](../src/game/dynamics.ts) · [竞赛与碰撞](../src/game/race.ts) · [AI 控制](../src/game/ai.ts)
