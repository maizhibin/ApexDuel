# 车库与驾驶调校

点发车区的车型名称打开车库，拖动赛车查看外形。用键盘时，Tab 可以把焦点移到预览画面，再按左右方向键旋转。车库里的性能条用于比较游戏内的车型。

![车库中的 Mercedes-AMG GT3](garage.webp)

## 选车建议

| 车型 | 0 到 100 km/h | 100 km/h 刹停距离 | 游戏中的驾驶特点 |
| --- | ---: | ---: | --- |
| BMW M4 GT3 EVO | 3.04 秒 | 22.1 米 | 转向平稳，适合先练习入弯点和走线 |
| Mercedes-AMG GT3 | 2.95 秒 | 22.9 米 | GT 组直道极速最高，进急弯前适合提早收油刹车 |
| Lamborghini Huracán GT3 EVO2 | 2.81 秒 | 21.3 米 | 转向响应快，连续弯可以用短按来修正方向 |
| Porsche 911 GT3 R | 2.66 秒 | 21.8 米 | GT 组起步最快，出弯回正后可以迅速拉开距离 |
| APEX Formula 01 | 2.17 秒 | 16.7 米 | 七挡，高速下压力大，适合同组竞速 |

以上为游戏物理引擎的实测值。在云峰国际赛道起点的铺装直道上，车辆沿赛道方向行驶，前方没有其他车辆。起步时间从静止全油门计到首次达到 100 km/h，不含倒计时。刹停单独从 100 km/h 全力制动至首次停车。模拟步长为 1/120 秒，时间保留两位小数，距离保留一位。

## 过弯和超车

- 油门、制动和转向共用轮胎抓地力。入弯前先在直道刹车，开始转向时释放刹车。全力制动时同时打方向会让车头更难转进弯心。
- 直道上对准前车尾部，出现「尾流跟车」时风阻会减小。接近前车后留出横向空间再变线，切出时还能带着已有的速度继续加速。
- 轮胎压上草地会损失抓地力，多只车轮出界的惩罚更明显。方向松开后会有回正辅助。擦撞护栏会损失速度，偏心碰撞会让车身偏转。
- AI 用赛道曲率规划制动点和速度，根据前车和相邻赛车留出的空间选择线路。难度影响起步反应、加速、制动点和弯速。AI 与玩家使用相同的轮胎、空气动力、路面和碰撞模型。

## 车型资料

车身、尾翼、轮毂、灯组、驾驶舱和涂装由本项目用 Three.js 建模。车型轮廓参考实车，内饰为适配游戏视野和屏幕尺寸的原创设计。仪表和引擎音效共用模拟转速。车重、动力、转速上限、换挡阈值、轮胎和空气动力等参数为游戏调校，仅适用于游戏内比较。游戏保留键盘转向辅助和车身偏转限制，采用简化的前后轴轮胎模型。

| 车厂资料 | 建模和音色参考 |
| --- | --- |
| [BMW M Motorsport · M4 GT3 EVO](https://www.bmw-m.com/en/fastlane/motorsport/race-cars/bmw-m4-gt3-evo.html) | 车身比例、双肾格栅、涡轮增压直列六缸 |
| [Mercedes-AMG Customer Racing · GT3](https://customerracing.mercedes-amg.com/en/mercedes-amg-gt3) | 长车头、竖条格栅、自然吸气 V8 |
| [Lamborghini Squadra Corse · Huracán GT3 EVO2](https://www.lamborghini.com/en-en/motorsport/motorsport-models/heritage) | 楔形车身、进气口、扩散器、自然吸气 V10 |
| [Porsche Motorsport · 911 GT3 R](https://newsroom.porsche.com/en_AU/2022/motorsports/porsche-911-gt3-r-generation-992-customer-racing-car-premiere-29225.html) | 圆形大灯、后置六缸与车尾轮廓 |

[车型参数](../src/game/vehicles.ts) · [轮胎与车身动力学](../src/game/dynamics.ts) · [竞赛与碰撞](../src/game/race.ts) · [AI 控制](../src/game/ai.ts)
