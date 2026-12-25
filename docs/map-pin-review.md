# Route pins at close range · 相邻行程站点

On Discover, the dot shows the city. The map can move it up to 6 CSS pixels. A background city that cannot keep its own 24 px square in that space disappears with its label. Search and the region list still include it.

在「发现」地图上，圆点标出城市位置，偏移不超过 6 个 CSS 像素。若普通城市在这个范围内放不下独立的 24 像素点击区，就同时隐藏圆点和名称。仍可搜索或从地区列表进入。

Numbered stops stay visible. Close stops can use smaller dots with numbers beside their names. Tapping within 12 px of several centres selects the nearest dot. An exact tie goes to the earlier stop. Each name also opens its own stop. The clear squares on web can extend away from the dots. The route follows the original coordinates.

行程站点始终显示。相邻站点可改用小圆点，把序号写在名称旁。轻点处距多个圆心均不超过 12 像素时，选最近的圆点，等距时选行程中较早的一站。也可直接点名称。网页上的独立点击区可以向外错开，路线仍按原坐标绘制。

## Zoom thresholds · 缩放临界值

The table covers all 21 templates, including the 130 px high map on a short phone. A pair needs the close-stop treatment **below** the listed scale. The relevant measurement is the larger of the horizontal and vertical gaps, since the hit areas are squares. For a gap of D map units the geometric cutoff is 12/D pixels per unit. The layout starts a little earlier at 13.078125/D, allowing one extra pixel and 1/64 px for hit testing and 2/64 px of rounding per dot. The two columns use these exact rules, rounded to four decimals. For a map plane W × H, divide the scale by min(W/490, H/400) to get zoom relative to All China. The last column does this for the layout cutoff at 390 × 304. A third stop or a control may also constrain placement.

逐对检查全部 21 条模板路线，包括短屏手机上高 130 像素的地图。低于表中临界值时，两个站点的点击区需要错开。正方形点击区取横、纵间距中的较大值 D。几何临界值为 12/D，布局另留点击检测和像素取整余量，临界值为 13.078125/D，单位为像素每地图单位。数值保留四位小数。地图宽 W、高 H 时，临界值除以 min(W/490, H/400) 即相对全国视图的倍数。末列为 390 × 304 地图的布局临界倍数。第三个站点或控件也可能影响布局。

| Template · 路线 | Stops · 站点 | D | 24 px | Layout · 布局 | 390 × 304 |
|---|---|---:|---:|---:|---:|
| Gardens of Jiangnan · 江南园林与水乡 | Shanghai – Suzhou · 上海—苏州 | 7.6 | 1.5789 | 1.7208 | 2.264× |
| Gardens of Jiangnan · 江南园林与水乡 | Shanghai – Hangzhou · 上海—杭州 | 11.6 | 1.0345 | 1.1274 | 1.483× |
| Gardens of Jiangnan · 江南园林与水乡 | Suzhou – Hangzhou · 苏州—杭州 | 11.1 | 1.0811 | 1.1782 | 1.550× |
| Pandas & 8D Chongqing · 熊猫与八维重庆 | Chengdu – Chongqing · 成都—重庆 | 21.5 | 0.5581 | 0.6083 | 0.800× |
| Avatar Peaks & Karst Rivers · 阿凡达山峰与桂林山水 | Zhangjiajie – Guilin · 张家界—桂林 | 39.3 | 0.3053 | 0.3328 | 0.438× |
| Greater Bay Food & Skyline · 大湾区美食与天际线 | Guangzhou – Shenzhen · 广州—深圳 | 8.0 | 1.5000 | 1.6348 | 2.151× |
| Greater Bay Food & Skyline · 大湾区美食与天际线 | Guangzhou – Hong Kong · 广州—香港 | 9.4 | 1.2766 | 1.3913 | 1.831× |
| Greater Bay Food & Skyline · 大湾区美食与天际线 | Shenzhen – Hong Kong · 深圳—香港 | 2.7 | 4.4444 | 4.8438 | 6.373× |
| History, Canals & Coast · 古都、运河与海岸 | Shanghai – Nanjing · 上海—南京 | 23.8 | 0.5042 | 0.5495 | 0.723× |
| Grand China Two-Week Loop · 两周中国精华环线 | Beijing – Xi’an · 北京—西安 | 61.9 | 0.1939 | 0.2113 | 0.278× |
| Grand China Two-Week Loop · 两周中国精华环线 | Xi’an – Chengdu · 西安—成都 | 40.5 | 0.2963 | 0.3229 | 0.425× |
| Grand China Two-Week Loop · 两周中国精华环线 | Chengdu – Guilin · 成都—桂林 | 56.5 | 0.2124 | 0.2315 | 0.305× |
| Yunnan from Lakes to Snow Peaks · 云南湖泊到雪山 | Kunming – Dali · 昆明—大理 | 23.4 | 0.5128 | 0.5589 | 0.735× |
| Yunnan from Lakes to Snow Peaks · 云南湖泊到雪山 | Kunming – Lijiang · 昆明—丽江 | 23.1 | 0.5195 | 0.5662 | 0.745× |
| Yunnan from Lakes to Snow Peaks · 云南湖泊到雪山 | Dali – Lijiang · 大理—丽江 | 12.8 | 0.9375 | 1.0217 | 1.344× |
| Beijing and Old Shanxi · 北京与古老山西 | Beijing – Datong · 北京—大同 | 23.8 | 0.5042 | 0.5495 | 0.723× |
| Beijing and Old Shanxi · 北京与古老山西 | Beijing – Pingyao · 北京—平遥 | 30.9 | 0.3883 | 0.4232 | 0.557× |
| Beijing and Old Shanxi · 北京与古老山西 | Datong – Pingyao · 大同—平遥 | 30.4 | 0.3947 | 0.4302 | 0.566× |
| Yellow Mountain and Porcelain · 黄山与瓷都 | Hangzhou – Huangshan · 杭州—黄山 | 15.0 | 0.8000 | 0.8719 | 1.147× |
| Yellow Mountain and Porcelain · 黄山与瓷都 | Hangzhou – Jingdezhen · 杭州—景德镇 | 24.1 | 0.4979 | 0.5427 | 0.714× |
| Yellow Mountain and Porcelain · 黄山与瓷都 | Huangshan – Jingdezhen · 黄山—景德镇 | 9.1 | 1.3187 | 1.4372 | 1.891× |
| Xi’an, Luoyang and Shaolin · 西安、洛阳与少林 | Xi’an – Luoyang · 西安—洛阳 | 28.6 | 0.4196 | 0.4573 | 0.602× |
| Two Harbours: Hong Kong and Macao · 双城记：香港与澳门 | Hong Kong – Macao · 香港—澳门 | 5.9 | 2.0339 | 2.2166 | 2.917× |

At 390 × 304, no fitted template has an impossible pair. At national zoom the affected templates are Gardens of Jiangnan, Greater Bay Food & Skyline, Yunnan from Lakes to Snow Peaks, Yellow Mountain and Porcelain, and Two Harbours. The saved Beijing–Xi’an example has no close numbered pair.

390 × 304 地图自动适配路线时，各模板均有足够的两站间距。全国视图下受影响的是江南、粤港大湾区、云南湖山、黄山与景德镇、港澳这五条路线。截图中的北京至西安行程没有相邻编号冲突。

On 320 px and 390 px wide phones, the fitted route checks at heights 130, 137, 150, 198, 222 and 304 px found these additional constraints. The heights refer to the map plane below Search.

在宽 320 和 390 像素的手机上，按路线自动适配后，实测搜索栏下方地图高度为 130、137、150、198、222 和 304 像素时，以下组合需要错开。这里的测量来自布局函数。

| Height · 地图高度 | Fitted zoom · 适配倍数 | Stops · 站点 |
|---|---|---|
| 130, 137, 150 | 11.111× | Shenzhen – Hong Kong · 深圳—香港 |
| 130, 137 | 1.261×, 1.458× | Shanghai – Nanjing · 上海—南京 |
| 130, 137, 150 | 0.638×, 0.737×, 0.829× | Xi’an – Chengdu · 西安—成都 |
| 130 | 0.638× | Beijing – Xi’an (rounding guard), Chengdu – Guilin · 北京—西安（含取整余量）、成都—桂林 |
| 198, 222, 304 | — | No pair · 无 |

Calculated from the bundled projections, `fitPhoneTrip` and `fit(national)`. Browser and device checks are separate.

数据由内置地图投影及布局函数计算，浏览器和真机需另行验证。
