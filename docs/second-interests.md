# Second interests for saved trips

The first interest comes from the catalogue. Each added interest is used only by the saved-trip tools. The source column gives the guide file, sight ID and English field. Bai Causeway already has History as its first interest, so the addition is Nature.

| City | Sight | First interest | Added interest | Guide sentence | Source |
| --- | --- | --- | --- | --- | --- |
| Beijing | 798 Art District | Modern city | History | Industrial pipes above the lanes make the old factory as interesting as the art. | `src/sightGuides/beijing.json` · `798` · `why[0]` |
| Beijing | Shichahai lake and hutongs | Food | Nature | Yinding Bridge crosses the pinch point between two lakes. | `src/sightGuides/beijing.json` · `shichahai` · `why[0]` |
| Beijing | Temple of Heaven | History | Nature | The park avenues are easier on wheels than the stepped marble platforms. | `src/sightGuides/beijing.json` · `temple-heaven` · `access[0]` |
| Chengde | Chengde Mountain Resort | History | Nature | A short walk beyond the palace brings you out among islands joined by narrow banks. | `src/sightGuides/chengde.json` · `cd-resort` · `why[0]` |
| Chengdu | Du Fu Thatched Cottage | History | Nature | Small bridges and raised sills break up the otherwise gentle garden walk. | `src/sightGuides/chengdu.json` · `dufu` · `access[0]` |
| Guangzhou | Guangdong Museum | History | Nature | Inside, the natural history displays take you from the city to the landscapes of Guangdong. | `src/sightGuides/guangzhou.json` · `guangdong-museum` · `why[0]` |
| Guangzhou | Yuexiu Park and Five Rams | Nature | History | The carving tells the story behind Guangzhou’s nickname, the City of Rams. | `src/sightGuides/guangzhou.json` · `yuexiu` · `why[0]` |
| Hangzhou | Bai Causeway | History | Nature | Pause between the trees to compare the smooth inner lake with the more open water beyond. | `src/sightGuides/hangzhou.json` · `bai` · `why[0]` |
| Hangzhou | Hefang Street | Food | History | Around Dajing Lane, the smell changes from sweet snacks to the dried roots sold by traditional medicine shops. | `src/sightGuides/hangzhou.json` · `hefang` · `why[0]` |
| Hangzhou | Longjing tea village | Nature | Food | A tasting and a bag to take away are different purchases. | `src/sightGuides/hangzhou.json` · `longjing` · `avoid[0]` |
| Hong Kong | Victoria Peak | Nature | Modern city | From this angle the tallest buildings appear to start halfway up the hill. | `src/sightGuides/hongkong.json` · `victoria-peak` · `why[0]` |
| Jingdezhen | Taoyangli old lanes | Food | History | Kiln workers reused old kiln bricks in the walls of houses here. | `src/sightGuides/jingdezhen.json` · `jd-taoyangli` · `why[0]` |
| Kunming | Kunming old streets | Food | History | On Guanghua Street a wedge of old shops follows the curve of a junction. | `src/sightGuides/kunming.json` · `km-old-street` · `why[0]` |
| Macao | Senado Square and Ruins of St Paul’s | History | Food | A trail of biscuit shops leads from Senado Square to the remains of a church. | `src/sightGuides/macao.json` · `mo-senado` · `why[0]` |
| Nanjing | Xuanwu Lake | Nature | History | At Xuanwu Lake the Ming wall runs alongside an everyday park. | `src/sightGuides/nanjing.json` · `xuanwu-lake` · `why[0]` |
| Qingdao | Badaguan villas and beach | History | Nature | One moment you are looking through pine branches at stone towers, the next at a line of surf. | `src/sightGuides/qingdao.json` · `qd-badaguan` · `why[0]` |
| Qingdao | Tsingtao Beer Museum | Food | History | Old copper brewing vessels fill a room at the Tsingtao Beer Museum. | `src/sightGuides/qingdao.json` · `qd-beer` · `why[0]` |
| Shanghai | East Nanjing Road | Food | History | Look above the bright signs for the old department stores. | `src/sightGuides/shanghai.json` · `nanjing-road` · `why[0]` |
| Shanghai | The Bund | Modern city | History | Facing only the towers leaves the old façades behind you. | `src/sightGuides/shanghai.json` · `bund` · `avoid[0]` |
| Shanghai | West Bund riverside | Modern city | History | Along the West Bund, old wharf structures still stand between the galleries and the river. | `src/sightGuides/shanghai.json` · `west-bund` · `why[0]` |
| Shanghai | Yu Garden | History | Nature | Openings in the walls turn a short garden walk into a series of framed views. | `src/sightGuides/shanghai.json` · `yuyuan` · `why[0]` |
| Shenyang | Beiling Park and Zhao Mausoleum | Nature | History | On the way to the Qing tomb, stone animals face each other across the path. | `src/sightGuides/shenyang.json` · `sys-beiling` · `why[0]` |
| Shenzhen | Lianhuashan Park | Nature | Modern city | From this modest hill, Futian’s broad central axis points straight between the towers. | `src/sightGuides/shenzhen.json` · `lianhuashan` · `why[0]` |
| Suzhou | Jinji Lake | Modern city | Nature | The paved lakeside stretches are fairly level. | `src/sightGuides/suzhou.json` · `jinji` · `access[0]` |
| Xi’an | Huaqing Palace | History | Nature | The surviving bath outlines show how the court built around natural springs. | `src/sightGuides/xian.json` · `huaqing` · `why[0]` |
| Xiamen | Nanputuo Temple | History | Nature | The lotus pond gives you space to see how Nanputuo’s halls climb into the green hillside behind them. | `src/sightGuides/xiamen.json` · `nanputuo` · `why[0]` |

Food outings use existing public meeting points from `src/diningGuide.ts` and the named streets in `src/dayEveningStops.json`. The planner checks them as optional outings in an available gap. Meal choices still come from `src/dayMeals.ts`. These outings do not count towards the number of catalogue sights.
