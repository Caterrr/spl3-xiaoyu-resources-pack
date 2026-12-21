import {findOrAddLanguageSwitcher,attachLanguagePicker} from './language-notice.js';
import weaponNamesZh from './weapon-display-names.js';
import {weaponNames, splatoonGear, raidersGear} from './customizer-names-en.js';
import japaneseStrings from './customizer-language-ja.js';
import koreanStrings from './customizer-language-ko.js';

const strings = Object.fromEntries(`
奇迹鱿鱿|Inkling Customizer
喷2|Splatoon 2
精英章鱼兵|Enemy Octoling
专业模型枪MG|Aerospray MG
专业模型枪RG|Aerospray RG
专业模型枪PG|Aerospray PG
N-ZAP85|N-ZAP '85
N-ZAP89|N-ZAP '89
N-ZAP83|N-ZAP '83
喷射清洁枪|Jet Squelcher
喷射清洁枪 改装|Custom Jet Squelcher
开瓶喷泉枪|Squeezer
开瓶喷泉枪 金属箔|Foil Squeezer
14式竹筒枪·甲|Bamboozler 14 Mk I
14式竹筒枪·乙|Bamboozler 14 Mk II
14式竹筒枪·丙|Bamboozler 14 Mk III
满溢泡澡泼桶|Bloblobber
满溢泡澡泼桶 装饰|Bloblobber Deco
对战场地 105（共通层）|Battle stage 105 (common layer)
斯普拉射击枪（Kensa）|Kensa Splattershot
北斋|Octobrush
北斋·新艺术|Octobrush Nouveau
高压油管枪|Goo Tuber
高压油管枪 改装|Custom Goo Tuber
爆炸泼桶|Explosher
爆炸泼桶 改装|Custom Explosher
斯普拉旋转枪（Kensa）|Kensa Mini Splatling
消防栓旋转枪 改装|Custom Hydra Splatling
熊先生印章伞|Grizzco Brella
熊先生印章狙击枪|Grizzco Charger
英雄北斋 Lv.1／复刻|Herobrush Lv.1 / Replica
英雄北斋 Lv.2|Herobrush Lv.2
英雄旋转枪 Lv.1／复刻|Hero Splatling Lv.1 / Replica
英雄旋转枪 Lv.2|Hero Splatling Lv.2
双重清洁枪|Dualie Squelchers
双重清洁枪 改装|Custom Dualie Squelchers
英雄机动枪 Lv.1／复刻|Hero Dualies Lv.1 / Replica
英雄机动枪 Lv.2|Hero Dualies Lv.2
新叶射击枪（Kensa）|Kensa Splattershot Jr.
.52加仑（Kensa）|Kensa .52 Gal
顶尖射击枪（Kensa）|Kensa Splattershot Pro
快速爆破枪（Kensa）|Kensa Rapid Blaster
北斋（Kensa）|Kensa Octobrush
开尔文525（Kensa）|Kensa Glooga Dualies
远距爆破枪|Range Blaster
远距爆破枪 改装|Custom Range Blaster
远距爆破枪（Grim）|Grim Range Blaster
L3卷管枪|L-3 Nozzlenose
L3卷管枪D|L-3 Nozzlenose D
公升4K|E-liter 4K
公升4K 改装|Custom E-liter 4K
4K准星枪|E-liter 4K Scope
4K准星枪 改装|Custom E-liter 4K Scope
飞溅泼桶|Slosher
飞溅泼桶 装饰|Slosher Deco
斯普拉旋转枪|Mini Splatling
斯普拉旋转枪 联名|Zink Mini Splatling
溅镀枪|Dapple Dualies
溅镀枪·新艺术|Dapple Dualies Nouveau
火热爆破枪|Blaster
冲涂爆破枪|Clash Blaster
冲涂爆破枪 新型|Clash Blaster Neo
火热爆破枪 改装|Custom Blaster
熊先生印章爆破枪|Grizzco Blaster
新星爆破枪|Luna Blaster
新星爆破枪 新型|Luna Blaster Neo
快速爆破枪|Rapid Blaster
快速爆破枪 装饰|Rapid Blaster Deco
快速爆破枪 精英|Rapid Blaster Pro
快速爆破枪 精英装饰|Rapid Blaster Pro Deco
四重弹跳手枪 黑|Dark Tetra Dualies
开尔文525|Glooga Dualies
开尔文525 装饰|Glooga Dualies Deco
斯普拉机动枪（Kensa）|Kensa Splat Dualies
四重弹跳手枪 白|Light Tetra Dualies
H3卷管枪（樱桃）|Cherry H-3 Nozzlenose
H3卷管枪|H-3 Nozzlenose
H3卷管枪D|H-3 Nozzlenose D
章鱼射击枪 复制|Octo Shot Replica
回旋泼桶|Sloshing Machine
回旋泼桶 新型|Sloshing Machine Neo
飞溅泼桶（苏打）|Soda Slosher
洗笔桶|Tri-Slosher
洗笔桶·新艺术|Tri-Slosher Nouveau
英雄射击枪 Lv.1|Hero Shot Lv.1
英雄射击枪 Lv.2|Hero Shot Lv.2
英雄泼桶 Lv.2|Hero Slosher Lv.2
英雄泼桶 Lv.1／复刻|Hero Slosher Lv.1 / Replica
小萤（和服与阳伞）|Marie (kimono and parasol)
新章鱼兵套装（女款）|Neo Octoling set (girl)
新章鱼兵套装（男款）|Neo Octoling set (boy)
机器人炸弹|Autobomb
旧3号的英雄射击枪|Agent 3’s Hero Shot
喷3|Splatoon 3
涂击队|Raiders
饭田·踌躇|Marina Agitando
8号（秩序篇）|Agent 8 (Side Order)
8号（章鱼扩展包）|Agent 8 (Octo Expansion)
秩序|Side Order
小鱼渲染大赛|Xiaoyu Render Contest
小鱼渲染大赛（维护中）|Xiaoyu Render Contest (Maintenance)
场景搭建（维护中）|Scene Builder (Under Maintenance)
场景搭建（测试版）|Scene Builder (Beta)
主题颜色|Theme colors
主题预设|Theme presets
恢复默认|Reset to default
自选颜色|Custom color
十六进制色号|Hex color code
神奇功能|Special Features
奇迹鱿鱿（喷3）|Inkling Customizer (Splatoon 3)
奇迹鱿鱿（涂击队）|Inkling Customizer (Raiders)
主要导航|Main navigation
个人链接|Social links
联系|Contact
首页|Home
关于|About
搜索武器|Search weapons
搜索服装|Search gear
分类|Category
找不到符合的项目|No results
正在读取目录…|Loading models…
清除搜索|Clear search
留言板|Guestbook
武器|Weapons
技能|Abilities
地图|Maps
场景|Scenes
杂物|Props
角色|Character
服装|Gear
装饰|Decor
喷3模型分类|Splatoon 3 models
涂击队模型分类|Raiders models
秩序模型分类|Side Order models
GitHub 个人主页，在新标签页打开|GitHub profile (opens in a new tab)
查看小红书二维码|Show Xiaohongshu QR code
查看微信二维码|Show WeChat QR code
小红书|Xiaohongshu
微信|WeChat
二维码待添加|QR code unavailable
关闭二维码窗口|Close QR code
查看原图|View full image
加载中|Loading
搭配选项|Customization options
搭配类别|Customization categories
收藏|Favorites
关闭收藏|Close favorites
添加到收藏|Add to favorites
已收藏|In favorites
应用搭配|Apply look
正在应用搭配…|Applying look…
应用搭配失败，请重试。|Couldn’t apply this look. Try again.
我的搭配|Saved Looks
摄影棚|Photo Studio
角色预览|Character preview
角色三维预览，拖动旋转、滚轮或双指缩放，也可使用方向键平移|3D character preview. Drag to rotate, scroll or pinch to zoom, or use arrow keys to pan.
重置|Reset
随机动作|Random pose
重试|Retry
导出|Export
骨骼＋控制器|Rig + controls
下载 Blender 文件（骨骼和控制器）|Download Blender file with rig and controls
下载 GLB|Download GLB
下载 VRM|Download VRM
PNG 透明底|Transparent PNG
导出 PNG|Export PNG
带背景|With Background
透明底|Transparent
种族|Species
性别|Gender
鱿鱼|Inkling
章鱼|Octoling
女|Female
男|Male
头部|Head
穿搭|Gear
颜色|Colors
动作|Poses
眉毛|Eyebrows
眉形|Eyebrows
发型|Hair
按武器类型筛选|Filter by weapon type
全部武器|All weapons
更新日志|Changelog
按品牌筛选|Filter by brand
隐藏耳朵|Hide ears
隐藏头发|Hide hair
全部品牌|All brands
无品牌|No brand
战斗鱿鱼|SquidForce
钢铁先锋|Zink
海月|Krak-On
罗肯贝格|Rockenberg
泽酷|Zekko
锻品|Forge
暖流|Firefin
帆立|Skalop
寺门|Splash Mob
时雨|Inkline
艾洛眼|Tentatek
暇古|Takoroka
无法无天|Annaki
鱿皇|Enperry
剑尖鱿|Toni Kensa
泽酷暖流|Z+F
散寿司|Barazushi
七轮|Emberz
熊先生商会|Grizzco
鱼干制造|Cuttlegear
服装分类|Gear categories
发饰|Headgear
衣服|Clothing
裤子|Bottoms
英雄哈伦裤|Hero Sarouel Pants
章鱼兵紧身裤|Octarian Leggings
Octa 短裙|Octa Skirt
Octa 紧身裤|Octa Leggings
司令裤（基础款）|Captain’s Pants (Base)
鞋子|Shoes
套装|Outfits
不佩戴|No headgear
不穿鞋|No shoes
不穿裤子|No bottoms
无|None
肤色|Skin Tone
自定义肤色|Custom skin tone
肤色十六进制颜色值|Skin tone hex code
发色渐变|Hair gradient
渐变起点|Gradient start
过渡长度|Transition length
发尾十六进制颜色值|Hair tip hex code
发尾颜色|Tip color
头发颜色|Hair Color
头发预设颜色|Hair color presets
选择头发颜色|Choose hair color
头发十六进制颜色值|Hair color hex code
眼睛颜色|Eye color
选择眼睛颜色|Choose eye color
姿势分类|Pose category
常用姿势|Common Poses
拍照与表情|Photo poses and expressions
武器入场|Weapon entry
武器店试拿|Weapon shop
当前武器|Current weapon
手持武器|Held weapon
不装备|Unequip
武器动作|Weapon poses
武器姿势 尚兴广场|The Square Show-Off
武器姿势|Flip Out
胜利动作|Victory poses
广场日常|Plaza activities
祭典|Splatfest
试穿与造型|Fitting and styling
宣传造型|Promotional poses
开发测试|Test poses
姿势列表|Pose list
选择武器|Choose a weapon
选武器|Choose weapon
换武器|Change weapon
‹ 返回动作|‹ Back to poses
卸下|Unequip
武器来源|Weapon source
可选武器|Available weapons
正在加载武器…|Loading weapons…
这个来源暂无同类武器|No matching weapons from this game
重新加载武器|Reload weapons
初始姿势|Default pose
自然站立|Standing
蹲姿|Crouching
挥手|Wave
飞吻|Blow a Kiss
盘腿坐|Sit Cross-Legged
倚墙|Lean Against a Wall
斜举手|Raise One Arm
爆破枪|Blaster
笔刷|Brush
刮水刀|Splatana
滚筒|Roller
猎鱼弓|Stringer
泼桶|Slosher
伞|Brella
射击枪|Shooter
双枪|Dualies
蓄力狙击枪|Charger
旋转枪|Splatling
轻量旋转枪|Mini Splatling
审查者|Heavy Edit Splatling
双重泼桶|Sloshing Machine
桶装旋转枪|Heavy Splatling
消防栓旋转枪|Hydra Splatling
鹦鹉螺|Nautilus
浴缸泼桶|Bloblobber
圆珠笔|Ballpoint Splatling
放松|Relax
交谈|Chat
静候|Wait
离场|Leave
取暖|Warm Up
伸懒腰|Stretch
问候|Greeting
占地斗士|Turf Warrior
站姿对战|Battle Stance
站姿交谈|Standing Chat
站姿 鱿鱼招牌姿势|Signature Inkling Pose
坐姿对战|Seated Battle Stance
坐姿交谈|Seated Chat
变身|Transform
大跳|Big Jump
调皮|Playful
发抖|Shiver
鱿鱼舞|Squid Dance
三色夺宝|Tricolor Battle
双人胜利 右|Paired Victory (Right)
双人胜利 左|Paired Victory (Left)
吃惊|Surprised
打电话|Phone Call
打哈欠|Yawn
打节拍|Tap to the Beat
打牌|Play Cards
待机变化|Idle Variation
掸灰|Dust Off
等候 列车|Wait for the Train
广场站姿|Plaza Stance
环顾四周|Look Around
街头站姿|Street Stance
看商店|Browse the Shop
看手机|Look at Phone
靠墙|Rest Against the Wall
挠脸|Scratch Face
挠头|Scratch Head
拍照|Take a Photo
俏皮站姿|Playful Stance
热舞|Energetic Dance
神气站姿|Proud Stance
耍酷|Strike a Cool Pose
思考|Think
跳舞|Dance
挺胸|Stand Tall
投球|Pitch a Ball
玩手机|Play on Phone
围坐聊天|Group Chat
席地坐|Sit on the Ground
悬腿坐|Sit with Feet Dangling
应援|Cheer
抓娃娃|Claw Machine
桌前看手机|Phone at the Table
桌前看书|Read at the Table
走秀|Runway Walk
坐台阶|Sit on Steps
坐台阶转角|Sit at the Corner of the Steps
坐椅子|Sit in a Chair
坐着交谈|Chat in a Chair
坐姿 列车|Sit on the Train
跟着人群跳|Jump with the Crowd
喝饮料|Have a Drink
挥毛巾|Wave a Towel
挥旗|Wave a Flag
祭典动作|Splatfest Pose
祭典花车|Ride the Splatfest Float
举手|Raise a Hand
练习舞步|Practice Dance Steps
录像|Record a Video
录制舞蹈|Record a Dance
头顶水母|Jellyfish on Head
自拍|Take a Selfie
店内|In the Shop
过场|Cutscene
试穿|Try On
任务|Mission
待机测试|Idle Test
amiibo 测试|amiibo Test
T 字站姿|T-pose
捏头像|Avatar Studio
/ 奇迹鱿鱿|/ Inkling Customizer
头像取景|Avatar framing
保存 PNG|Save PNG
用于头像|Use as Avatar
戴法|Wear style
戴法 1|Style 1
戴法 2|Style 2
头像设置|Avatar settings
设置分类|Settings categories
镜头|Camera
背景|Background
取景|Framing
正脸|Headshot
半身|Half Body
自由|Free Camera
表情|Expression
自然|Neutral
裁切比例|Crop ratio
横竖切换|Swap portrait / landscape
微笑|Smile
嘟嘴|Pout
挑眉|Raised Brow
旋转|Rotate
俯仰|Tilt
缩放|Zoom
拖动画面移动角色，方向键可微调。|Drag to reposition the character. Use arrow keys for fine adjustments.
镜头复位|Reset Camera
作品|Game
墨色|Ink color
五官选项|Facial features
外观选项|Appearance options
服装选项|Gear options
背景颜色|Background color
背景类型|Background type
波点|Polka dots
图片|Image
渐变预设|Gradient presets
杏桃|Peach
雾蓝|Misty blue
暮紫|Twilight lilac
青柠|Lime
起始色|Start color
结束色|End color
渐变方向|Gradient direction
斜向|Diagonal
水平|Horizontal
垂直|Vertical
波点颜色|Dot color
波点大小|Dot size
自定义背景|Custom background
上传图片|Upload image
密集程度|Dot density
背景作品|Background game
NSO 背景预设|NSO background presets
正在加载背景预设…|Loading background presets…
背景预设加载失败，请重新打开。|Couldn’t load the presets. Reopen the panel to retry.
背景图片加载失败，请重试。|Couldn’t load the background. Try again.
选择图片|Choose image
更换图片|Replace image
移除图片|Remove image
水平取景|Horizontal crop
垂直取景|Vertical crop
居中并重置缩放|Reset crop
正在读取图片…|Opening image…
无法读取图片，请换一张重试。|Couldn’t open this image. Try another.
图片可在本次使用，刷新后需重新选择。|This image is available for this session. Choose it again after refreshing.
请选择小于 25 MB 的图片。|Choose an image smaller than 25 MB.
自选颜色|Custom color
米白|Cream
天蓝|Sky Blue
浅粉|Light Pink
薄荷|Mint
白色|White
炭黑|Charcoal
返回留言板|Back to Guestbook
返回奇迹鱿鱿|Back to Customizer
返回|Back
保存账号头像|Save Profile Picture
经典短裤|Classic Shorts
紧身长裤|Skinny Pants
墨色紧身裤|Ink-Colored Leggings
墨色花纹紧身裤|Patterned Ink Leggings
破洞紧身裤|Ripped Black Leggings
哈伦裤|Harem Pants
跑步短裤|Running Shorts
休闲长裤|Casual Pants
裙式短裤|Skort
五分裤|Knee-Length Shorts
运动长裤|Track Pants
紧身短裤|Fitted Shorts
九分裤|Cropped Pants
不穿下装|No bottoms
无下装|No bottoms
使用请标明作者：|Please credit the creator:
打开喝猫撸奶茶的小红书主页（新标签页）|Open the creator’s Xiaohongshu profile (new tab)
不行！|Nope!
收到！|Got it!
登录或注册账号|Sign in or create an account
登录|Sign In
关闭|Close
注册账号|Create Account
注册新账号|Create an Account
已有账号？登录|Already have an account? Sign in
注册并登录|Sign Up
账号|Username
个人中心|Your profile
账号资料|Account
复制账号|Copy username
账号已复制。|Username copied.
可选中账号名复制。|Select the username to copy it.
查看密码|Show password
隐藏密码|Hide password
请在浏览器的密码管理器中查看已保存的密码。|View saved passwords in your browser's password manager.
未找到本账号的已保存密码。|No saved password was found for this account.
正在同步搭配…|Syncing looks…
密码|Password
确认密码|Confirm password
账号可用中文、英文字母或数字。密码可用英文字母或数字。|Usernames can include Chinese characters, letters, or digits. Passwords use letters and digits.
更换头像|Change Profile Picture
退出登录|Sign Out
请保存账号和密码|Save your username and password
账号或密码一旦遗忘，将无法找回。|Account recovery is unavailable if you forget your username or password.
返回修改|Go Back
已记住，注册|I’ve saved them. Sign Up
处理中…|Working…
两次输入的密码不一致，请再确认。|The passwords don’t match. Check them and try again.
账号限 1–24 个字符，可用汉字、英文字母或数字。|Use 1–24 Chinese characters, letters, or digits for your username.
请输入密码。|Enter a password.
密码只能使用英文字母或数字。|Passwords can only contain letters and digits.
密码过长，请缩短后重试。|Use a shorter password and try again.
账号或密码不正确。|Incorrect username or password.
账号资料加载失败。|Couldn’t load your account.
账号服务暂时不可用。|Account service is temporarily unavailable.
连不上账号服务。|Couldn’t connect to the account service.
关闭我的搭配|Close Saved Looks
看当前|View Current
搭配名称|Look name
搭配|Look
保存当前搭配|Save Current Look
还没有保存的搭配。|No saved looks yet.
当前搭配|Current Look
套用|Apply
套用到头像|Apply to Avatar
删除|Delete
已删除搭配。|Look deleted.
无法保存更改，请检查浏览器的存储设置。|Couldn’t save changes. Check your browser storage settings.
这套搭配已保存。|This look is already saved.
搭配保存失败，请检查浏览器的存储设置。|Couldn’t save this look. Check your browser storage settings.
搭配已保存在此设备。|Look saved on this device.
不戴发饰|No headgear
基础姿势|Basic poses
站立|Standing
自信站姿|Confident stance
广场待机|Plaza idle
坐姿|Sitting
红色|Red
金色|Gold
棕色|Brown
灰色|Gray
紫色|Purple
粉色|Pink
青色|Teal
搭配已保存。|Look saved.
已存本机，等待同步。|Saved on this device. Sync pending.
全身 T 姿势预览|Full-body T-pose preview
正在加载预览…|Loading preview…
暂无搭配可预览。|No look to preview.
搭配预览加载失败。|Couldn’t load the look preview.
武器加载失败，请重新选择。|Couldn’t load the weapon. Choose it again to retry.
武器加载失败。|Couldn’t load the weapon.
姿势加载失败。|Couldn’t load the pose.
动作加载失败。|Couldn’t load the pose.
正在切换动作…|Changing pose…
加载搭配…|Loading your look…
搭配加载失败。|Couldn’t load your look.
正在加载角色…|Loading character…
角色加载失败。|Couldn’t load the character.
正在加载搭配目录…|Loading the gear catalog…
搭配目录加载失败。|Couldn’t load the gear catalog.
页面加载失败。|Couldn’t load the page.
当前浏览器无法开启三维预览，可以尝试开启硬件加速。|Your browser couldn’t start the 3D preview. Try enabling hardware acceleration.
无法打开三维预览，可以尝试开启浏览器硬件加速。|Couldn’t start the 3D preview. Try enabling hardware acceleration.
三维预览已暂停，正在恢复…|Restoring the 3D preview…
三维预览已中断。|The 3D preview was interrupted.
正在导出 PNG…|Exporting PNG…
正在打包模型与贴图…|Preparing the model and textures…
下载未完成，请重新点击下载。|Download failed. Click to try again.
在 Blender 中打开文件，点击 ▶ 或按 Alt + P 载入搭配，然后保存。|Open the file in Blender. Click ▶ or press Alt + P to load the look, then save.
请先登录，再保存账号头像。|Sign in before saving your profile picture.
头像保存失败，请重试。|Couldn’t save the avatar. Try again.
照片保存失败，请重试。|Couldn’t save the photo. Try again.
二维码加载失败。|Couldn’t load the QR code.
打不开的原因99%是因为：没开vpn🪜/网不好/vpn不好。|Loading issues are usually related to your connection or VPN.
解决方法：开vpn/买个好用的vpn/连个快的网/换一个浏览器/换一台设备/找你的朋友要一个vpn|Try a faster connection, switch your VPN on or change servers, or try another browser or device.
这套衣服自带鞋子，换下后恢复所选鞋子。|This outfit includes shoes. Switch outfits to restore your selected shoes.
这套衣服自带下装，换下后恢复所选裤子。|This outfit includes bottoms. Switch outfits to restore your selected bottoms.
这套衣服自带帽子，换下后恢复所选发饰。|This outfit includes headgear. Switch outfits to restore your selected headgear.
这套衣服自带鞋子。|This outfit includes shoes.
这套衣服自带下装。|This outfit includes bottoms.
这套衣服自带帽子。|This outfit includes headgear.
模型库|Model Library
跳到模型库选择|Skip to model library selection
选择模型库|Choose a model library
斯普拉遁3模型资源库，提供分类预览与 Blender、GLB 下载。|A Splatoon model library with 3D previews and Blender and GLB downloads.
奇迹鱿鱿：搭配涂击队角色、发型与服装，实时预览并下载带骨骼和贴图的 GLB。|Customize your character, preview your look in 3D, and download a rigged GLB with textures.
在奇迹鱿鱿捏头像，给其他玩家留言和回复。|Make an avatar in the Inkling Customizer and leave messages for other players.
关于模型库|About the Model Library
这是啥网站？|What is this site?
一个很全的斯普拉遁模型库，用于 Blender 二创|A Splatoon model library for creating fan art in Blender.
为什么要做？|Why did I make it?
因为作者在 10.0 版本更新后想做新武器的渲染，但是苦于一直找不到模型|After update 10.0, I wanted to render the new weapons but couldn’t find the models.
最近发现 GPT 可以解包了，所以花了 20 亿+ token 整理了这个网站，希望可以帮到大家：）|I found that GPT could help unpack the files and spent over 2 billion tokens putting this site together. I hope it helps!
作者是谁？|Who made it?
小鱼，全小红书最支持鲨鱼坐骑的人|I’m Xiaoyu, the biggest Reefslider fan on Xiaohongshu.
欢迎关注我|Follow me
欢迎关注我，打开小红书主页|Follow me on Xiaohongshu
！虽然我已经退坑半年了|! Though I haven’t played in six months.
使用须知？|How should I use it?
不要做任何可能让主包收到律师函的事情，自己悄悄用|Please use the assets responsibly and avoid anything that might get me a legal letter.
是否能商用？|Can I use this commercially?
任何形式的直接/间接商用都完全禁止！|All commercial use, direct or indirect, is strictly prohibited!
支持作者|Support the creator
点一个|Leave a
关注我的小红书|follow me on Xiaohongshu
，用的时候 @ 一下我|, and tag me when you use the assets.
有 bug？|Found a bug?
大 bug 可以通过|For major bugs, message me on
给我反馈，小 bug 忍一忍就过去了|. Minor glitches can wait.
下载模型|Download model
关闭模型预览|Close model preview
加载模型|Load model
加载模型…|Loading model…
拖动旋转 · 双指缩放|Drag to rotate · Pinch to zoom
拖动旋转 · 滚轮缩放|Drag to rotate · Scroll to zoom
版本|Version
模型版本|Model version
地图版本|Map version
原色|Original color
墨水颜色|Ink color
墨水十六进制颜色值|Ink color hex code
墨水预设色|Ink color presets
自定义墨水颜色|Custom ink color
橙|Orange
黄|Yellow
黄绿|Lime
青绿|Teal
蓝|Blue
靛紫|Indigo
紫|Purple
粉|Pink
白|White
黑|Black
显示背景|Show background
隐藏背景|Hide background
当前浏览器无法开启三维预览，仍可下载模型|3D preview is unavailable in this browser. You can still download the model.
准备预览…|Preparing preview…
预览加载失败，仍可尝试下载模型。|Couldn’t load the preview. You can still try downloading the model.
准备下载|Preparing download
下载失败，重试|Download failed. Retry
暂无模型|No models yet
资源待补充|More assets coming
模型列表加载失败。|Couldn’t load the model list.
重试下载|Retry download
正在导出…|Exporting…
导出所选墨色|Export selected ink color
换色失败，请重新选色|Couldn’t change the ink color. Choose a color to retry.
正在换色…|Changing ink color…
请输入六位十六进制颜色值|Enter a six-digit hex color code.
从奇迹鱿鱿捏一个自己的头像|Create a custom avatar in the Inkling Customizer
去捏头像|Create an Avatar
发送留言|Post Message
取消|Cancel
取消回复|Cancel Reply
怎么称呼你？|What should we call you?
想说点什么？|What would you like to say?
昵称|Nickname
正在加载留言…|Loading messages…
最新留言|Latest Messages
留言内容|Message
请填写内容|Enter a message
请填写昵称|Enter a nickname
回复|Reply
回复内容|Reply
发送回复|Post Reply
写下你的回复…|Write your reply…
头像已更新。|Avatar updated.
刚刚|Just now
已删除。|Deleted.
还没有留言。|No messages yet.
置顶|Pinned
取消置顶|Unpin
已置顶。|Message pinned.
已取消置顶。|Message unpinned.
确认删除|Confirm deletion
删除这条留言？已有回复会保留。|Delete this message? Existing replies will stay.
删除这条回复？|Delete this reply?
删除这条留言？|Delete this message?
删除中…|Deleting…
确定删除|Delete
这条留言已删除|This message was deleted.
赞|Like
点赞|Like
取消点赞|Unlike
回复加载失败。|Couldn’t load replies.
重试加载回复|Retry loading replies
回复分页加载失败。|Couldn’t load more replies.
留言加载失败。|Couldn’t load messages.
正在发送…|Posting…
回复已发送。|Reply posted.
留言已发送。|Message posted.
已发送，稍后刷新可查看。|Posted. Refresh in a moment to see it.
暂时连不上留言板，请稍后重试。|Couldn’t reach the guestbook. Please try again shortly.
操作未完成，请重试。|The action didn’t finish. Try again.
这个浏览器已启用作者管理。|Author moderation is enabled in this browser.
此浏览器尚未授权。作者可以在 Cloudflare 中核对并授权这个浏览器编号。|This browser isn’t authorized. The site owner can verify and authorize this browser ID in Cloudflare.
留言板管理状态加载失败。|Couldn’t load the guestbook moderation status.
场景摄影棚|Scene Studio
‹ 返回搭配|‹ Back to Customizer
上传照片|Upload Photo
交换宽高|Swap Width and Height
保存图片|Save Image
全屏预览|Full Screen
退出全屏|Exit Full Screen
全景|Wide Shot
分享|Share
加入场景|Add to Scene
喷 3|Splatoon 3
地面投影|Ground Shadows
场景成员|Scene Members
场景预览，拖动旋转，双指或滚轮缩放|Scene preview. Drag to rotate, pinch or scroll to zoom.
墨点|Ink Dots
壁纸已生成|Wallpaper Ready
壁纸预览|Wallpaper Preview
复制|Duplicate
夜景|Night
完成|Done
宽|Width
高|Height
导出倍率|Export Scale
导出壁纸|Export Wallpaper
导出的壁纸|Exported wallpaper
底色|Base Color
当前项目|Current Project
手机|Phone
拖动摆放|Drag to Place
搜索模型|Search models
摄影棚设置|Studio settings
摆放|Placement
收藏搭配|Save Look
新建|New
方形|Square
日落|Sunset
柔光|Soft Light
标准|Standard
格式|Format
桌面|Desktop
模型类别|Model category
添加角色或道具|Add character or prop
渐变|Gradient
渲染精度|Render Quality
游戏|Game
灯光|Lighting
灯光颜色|Light Color
照片|Photo
画幅|Aspect Ratio
画面|Composition
移出场景|Remove from Scene
纯色|Solid Color
编辑搭配|Edit Look
自定义|Custom
超采样 2×|2× Supersampling
适配全景|Fit Scene
选中角色|Selected Character
特写|Close-up
透明|Transparent
配色|Accent Color
重命名|Rename
重试加载|Retry Loading
项目|Projects
项目名称|Project Name
预设|Preset
＋ 喷 3 角色|＋ Splatoon 3 Character
＋ 涂击队角色|＋ Raiders Character
角色模型|Character Models
其他标签页更新了原项目，当前改动已保存为副本。|Another tab updated this project. Your changes were saved as a copy.
项目未能保存，请检查浏览器存储空间。|Couldn’t save the project. Check your browser storage.
三维预览已暂停，正在等待浏览器恢复…|3D preview paused. Waiting for the browser to restore it…
背景照片读取失败，请重新选择。|Couldn’t read the background photo. Choose it again.
左右|Left / Right
高度|Height
前后|Front / Back
大小|Scale
主光|Key Light
环境光|Ambient Light
方向|Direction
曝光|Exposure
动作目录不可用|Pose catalog unavailable
动作目录加载失败。|Couldn’t load the pose catalog.
初始站姿|Default stance
我的摄影棚|My Studio
正在导出壁纸…|Exporting wallpaper…
请先选择背景照片。|Choose a background photo first.
分享未完成，可以点击保存图片。|Sharing didn’t finish. You can save the image.
新摄影棚|New Studio
已收藏搭配|Look saved
应用|Apply
加入|Add
正在加载…|Loading…
目录暂时无法读取|The catalog is temporarily unavailable.
没有匹配的模型|No matching models
摄影棚启动失败。|Couldn’t start the scene studio.
这张图超过导出上限，请调低倍率或尺寸。|The image exceeds the export limit. Reduce the scale or dimensions.
设备内存不足，请调低导出倍率。|The device ran out of memory. Reduce the export scale.
图片生成失败，请调低导出倍率。|Couldn’t generate the image. Reduce the export scale.
两段连爆|Double Burst
动效预览|Effect Preview
向外炸开|Outward Burst
点四下「不行！」试试|Press “Nope!” four times.
点三下「不行！」试试|Press “Nope!” three times.
粒子动效试玩|Particle Effects Demo
选择动效|Choose an effect
重新打开弹窗|Reopen Dialog
重玩|Replay
高抛散落|High Scatter
可点「重玩」|Press Replay to try again
弹窗已关闭|Dialog closed
GLB 为静态组合；Blender 保留骨骼与独立部件。|The GLB is static. Blender includes the rig and separate parts.
GLB 为默认布局；Blender 文件保留其他模式集合。|The GLB uses the default layout. Blender includes collections for other modes.
保留游戏中托盘与盐晶的原始位置。盐晶的透光效果使用通用材质近似。|The tray and salt crystals use their in-game positions. A standard material approximates the crystals’ translucency.
原始待机动画首帧与显隐状态；静态主体展示，Blender 保留隐藏的源辅助网格，GLB 只含可见主体|Uses the first idle frame and original visibility. Blender keeps the hidden helper meshes. The GLB contains the visible model.
原始节庆装饰组合，不含建筑地基。|Original festival decorations without the building foundation.
原始连接骨直列组合；GLB 为静态姿态，Blender 保留骨骼。|The parts follow the original joint alignment. The GLB is static. Blender includes the rig.
原始骨架中立组合；GLB 为静态姿态，Blender 保留骨骼。|The model uses the original rig’s neutral pose. The GLB is static. Blender includes the rig.
按原始 Wait00 待机动画首帧定格；GLB 为静态模型，Blender 保留原骨架。|Uses the first frame of the Wait00 idle animation. The GLB is static. Blender includes the original rig.
按原始展开动画末帧组合，含4罐饮料；GLB 为静态模型，Blender 保留骨架。|Assembled at the last deployment frame with four cans. The GLB is static. Blender includes the rig.
按原始部署装置挂点组合，含顶部无人机；GLB 为静态模型，Blender 保留骨架。|Uses the original mounting points, including the top drone. The GLB is static. Blender includes the rig.
按原连接骨的中立姿态组合；GLB 为静态模型，Blender 保留独立部件与骨骼。|Uses the original joints’ neutral pose. The GLB is static. Blender includes the rig and separate parts.
游戏专用顶点动画未转换，当前提供静态模型。|This is a static model. It uses no in-game vertex animation.
部分画面或效果由游戏运行时生成，保留原始占位材质。|The game generates some effects at runtime. The model keeps the original placeholder materials.
账号已更换，请重新保存。|The account has changed. Save again.
应用到摄影棚|Apply to Studio
搭配目录不匹配，请刷新重试|The gear catalog doesn’t match this game. Refresh and try again.
预览范围为空|There’s nothing to preview.
保存失败|Couldn’t save
项目未能保存|Couldn’t save the project
副本|Copy
未知角色来源|Unknown character source
角色目录加载失败|Couldn’t load the character catalog
模型没有可显示的几何体|This model has no visible geometry.
照片生成失败，请关闭后重试。|Couldn’t generate the photo. Close this dialog and try again.
正在取景…|Preparing the shot…
角色取景失败，请关闭后重试。|Couldn’t frame the character. Close this dialog and try again.
留言|Message
Big Run 预告|Big Run Teaser
使用形态|Active Form
信标|Beacon
傍晚|Evening
区域|Zone
升级形态 1|Upgrade 1
升级形态 2|Upgrade 2
原木色|Natural Wood
发射台|Launch Pad
大型跑|Big Run
女款|Female Variant
对战|Battle
对战 00|Battle 00
对战 01|Battle 01
导弹|Missile
展示形态|Display Form
布局 00|Layout 00
布局 01|Layout 01
布局 03|Layout 03
布局 04|Layout 04
常规|Standard
开场|Opening
五倍标线器|Hi-Fiver
弹丸形态|Projectile
木箱|Wooden crate
滑轨环|Grind rail ring
破损的漂流船|Damaged boat
夜间|Nighttime
街机|Arcade cabinet
调查机甲|Exploration Bot
破损的调查机甲|Damaged Exploration Bot
营地待机|At camp
挖掘|Digging
飞驰之主的炸弹车|Paincourse bomb cart
待机开盖|Idle · Open
行驶合盖|Moving · Closed
大型关卡平台|Large stage platform
常规版|Standard
Octa 版|Octa
海事展柜组|Maritime display cases
电脑整套|Complete set
复古电脑套装|Retro computer set
连接线组|Cables
键盘与鼠标|Keyboard & mouse
广场信号灯|Square traffic lights
带按钮|With button
无按钮|Without button
行人信号灯|Pedestrian signal
广场电线杆|Square utility pole
贴纸款|With stickers
素面款|Plain
广场路牌|Square street signs
指路牌|Direction sign
警示牌与电线杆|Warning sign & pole
独立警示牌|Standalone warning sign
深海 6500 潜水艇|Shinkai 6500 submersible
机械臂可调|Articulated arms
大型款|Large
手牌|Hand of cards
单卡|Single card
瓶身|Bottle
屏障|Screen
弹体|Projectile
发射筒|Launcher
左手|Left hand
右手|Right hand
固定版|Fixed
混沌祭典旗组|Chaos festival banners
鸽子|Pigeon
灰鸽|Grey pigeon
白鸽|White pigeon
滚筒首领|Octo Samurai
持剑|Sword
骑乘|Motorbike
敌人|Enemies
深海地铁 · 持剑|Octo Expansion · Sword
深海地铁 · 骑乘|Octo Expansion · Motorbike
配件|Accessories
深海地铁墨水罐|Octo Expansion Ink Tank
背带 S|Harness S
背带 M|Harness M
背带 L|Harness L
深海睡袋 · 背带 S|Bedroll · Harness S
深海睡袋 · 背带 M|Bedroll · Harness M
深海睡袋 · 背带 L|Bedroll · Harness L
武器店店员|Sheldon
待机|Idle
余额不足|Not enough cash
致谢|Thank you
掌机无线适配器|Handheld wireless adapter
掌机放大镜|Handheld screen magnifier
绿色款|Green
灰色款|Grey
最终战墨池平台|Final battle ink platforms
双层款|Double deck
方块款|Cube
立柱款|Column
卷尺泡泡糖|Bubble gum tape
三色组合|Three colours
碰碰球|Clackers
三件套|Set of three
紫柄|Purple handle
黄柄|Yellow handle
钓鱼玩具|Fishing game
弹弓玩具|Toy slingshots
双人组合|Two-player set
拉伸组合|Drawn and relaxed
双色黏黏手玩具|Sticky hands duo
练习靶|Practice target
三重龙卷风导弹|Triple Inkstrike missile
日间|Daytime
样式 1|Style 1
样式 2|Style 2
橙色|Orange
水蓝|Aqua
滚球|Roller Ball
珍珠|Pearl
珍珠信标|Pearl Beacon
生成点|Spawn Point
生成点 2|Spawn Point 2
男款|Male Variant
祭典上半场|Splatfest First Half
祭典下半场|Splatfest Second Half
祭典结束|Splatfest Afterparty
祭典预告|Splatfest Teaser
移动塔|Moving Tower
穿法 2|Style 2
米黄|Beige
粉红|Pink
红棕|Reddish Brown
绿色|Green
背包形态|Backpack Form
营地 1|Camp 1
营地 2|Camp 2
营地 3|Camp 3
蓝紫|Blue Violet
蓝色|Blue
蓝色标签|Blue Label
解锁演出|Unlock Cutscene
追击|Chase
通关后|After Clearing
非祭典|Outside Splatfest
预告演出|Teaser Cutscene
首领战|Boss Battle
黄绿标签|Lime Label
柱鱼|Fish Stick
蛇鱼|Steel Eel
长龙蛇鱼|Giant Steel Eel
高塔鱼|Stinger
特大份高塔鱼|Jumbo Stinger
蝙蝠鱼|Drizzler
机械师|Mechanic
墨灵 A|Inkling A
墨灵 B|Inkling B
章鱼 A|Octoling A
章鱼 B|Octoling B
终战 B 区|Final Battle Area B
静态布局|Static Layout
静态场景|Static Scene
折叠椅|Folding Chair
机械师座椅|Mechanic’s Seat
对战装置|Battle Device
传送装置|Teleporter
冲浪板|Surfboard
火山岩|Volcanic Rock
漂流椰壳|Drift Coconut
金属提桶|Metal Bucket
带盖收纳盒|Lidded Storage Box
漂流玻璃瓶|Drift Glass Bottle
压扁的饮料罐|Crushed Drink Can
漂流塑料瓶|Drift Plastic Bottle
塑料提桶|Plastic Bucket
漂流壳件|Drift Shell
喷雾罐|Aerosol Can
终战海岸|Final Battle Coast
天象馆演出 1|Planetarium Cutscene 1
天象馆演出 2|Planetarium Cutscene 2
天象馆演出 3|Planetarium Cutscene 3
炸弹鱼|Steelhead
垫肩飞鱼|Flyfish
铁板鱼|Scrapper
鼹鼠鱼|Maws
潜水鱼|Flipper-Flopper
铁球鱼|Big Shot
锅盖鱼|Slammin’ Lid
横纲|Cohozuna
辰龙|Horrorboros
巨颚|Megalodontia
泥鲑鱼|Mudmouth
运金鲑鱼|Goldie Carrier
饮料机|Tacticooler
屏障装置|Big Bubbler
绒毛章鱼女战士护目镜（海带）|Fuzzy Octoling Goggles (Kelp)
超大帽|Oversized Hat
打工头盔 重装|Heavy Salmon Run Helmet
打工头盔 霓虹|Neon Salmon Run Helmet
打工头盔 卡其色|Khaki Salmon Run Helmet
打工头盔 红色|Red Salmon Run Helmet
打工头盔 橘色|Orange Salmon Run Helmet
打工头盔 绿色|Green Salmon Run Helmet
打工头盔 黄色|Yellow Salmon Run Helmet
打工头盔 粉红色|Pink Salmon Run Helmet
打工头盔 蓝色|Blue Salmon Run Helmet
打工头盔 黑色|Black Salmon Run Helmet
打工头盔 白色|White Salmon Run Helmet
打工头盔 银色|Silver Salmon Run Helmet
打工头盔 金色|Gold Salmon Run Helmet
打工帽 绿色|Green Salmon Run Cap
打工帽 灰色|Gray Salmon Run Cap
打工帽 蓝色|Blue Salmon Run Cap
打工帽 黑色|Black Salmon Run Cap
打工帽 白色|White Salmon Run Cap
打工帽 黄色|Yellow Salmon Run Cap
打工帽 海军蓝|Navy Salmon Run Cap
保留游戏文件里的船、浮石和原始摆放位置。|Includes the boats, floating rocks, and their original placement from the game files.
按游戏文件还原静态布局，保留原始模型。水面、灯光和投影依赖游戏实时效果。|The static layout uses the original models and placements. Water, lighting, and shadows rely on in-game rendering.
有效的头像图片|Valid avatar image
分页位置无效。|Invalid pagination position.
只有网站作者可以置顶留言。|Only the site owner can pin messages.
这条主留言已不存在。|The original message no longer exists.
留言服务正在连接数据库。|The guestbook is connecting to its database.
留言编号无效。|Invalid message ID.
请重新选择头像。|Choose your avatar again.
头像格式无效。|Invalid avatar format.
请选择 128 像素的留言头像。|Choose a 128 × 128 pixel guestbook avatar.
请求格式无效。|The request format is invalid.
请求内容为空。|The request was empty.
内容过大。|The content is too large.
操作太频繁，请稍后再试。|Too many requests. Try again in a moment.
登录已过期，请重新登录。|Your session expired. Sign in again.
搭配格式无效。|Invalid look format.
请输入搭配名称。|Enter a name for your look.
搭配内容无效。|This look contains invalid settings.
登录信息无效。|Invalid sign-in information.
这个账号名已被使用。|That username is already taken.
请先登录。|Sign in to continue.
找不到这个操作。|This action isn’t available.
找不到这个页面。|Page not found.
找不到头像。|Avatar not found.
无法识别访客，请刷新页面。|Couldn’t identify this visitor. Refresh the page.
这条留言已不存在。|This message no longer exists.
你没有删除这条留言的权限。|You don’t have permission to delete this message.
删除权限已变更，请刷新。|Your deletion permissions changed. Refresh the page.
请输入 1–24 个字符的昵称。|Enter a nickname with 1–24 characters.
留言长度为 1–500 个字符。|Messages must be 1–500 characters long.
发送标记无效。|Invalid message submission. Try again.
同一次发送的内容已更改。|The message changed during submission.
原留言已不存在。|The original message no longer exists.
原留言已删除。|The original message was deleted.
置顶状态无效。|Invalid pin status.
点赞状态无效。|Invalid like status.
请从留言板页面操作。|Open the guestbook to perform this action.
留言服务暂时不可用。|The guestbook is temporarily unavailable.
奇迹鱿鱿-头像.png|Inkling-Customizer-Avatar.png
分享搭配|Share Outfit
复制搭配链接|Copy outfit link
查看闪卡|View foil card
显示分享二维码|Show share QR code
穿搭闪卡|Outfit foil card
正在生成二维码…|Generating QR code…
二维码生成失败，请重新打开开关。|Could not generate the QR code. Turn the switch back on to retry.
生成次数过多，请稍后再试。|Too many new codes. Try again later.
保存分享卡|Save share card
长按图片，保存到相册。|Touch and hold the image, then choose Save to Photos.
搭配链接|Outfit link
搭配链接已复制。|Outfit link copied.
请手动复制搭配链接。|Copy the outfit link manually.
正在生成分享卡…|Making share card…
分享卡已生成。|Share card is ready.
分享卡生成失败，请重试。|Couldn’t make the share card. Try again.
无法分享这套搭配。|Couldn’t share this outfit.
扫码试穿|Scan to try on
试穿这套|Try on this outfit
保存到我的搭配|Save to My Looks
已保存到我的搭配|Saved to My Looks
这个搭配链接无效。|This outfit link is invalid.
已保存|Saved
导入搭配|Import
分享链接或分享码|Share link or code
预览搭配|Preview look
保存新搭配|Save new look
保存修改|Save changes
另存为新搭配|Save as new look
导入到我的搭配|Add to My Looks
已在我的搭配中|Already in My Looks
搭配已导入。|Look added to My Looks.
修改已保存。|Changes saved.
当前搭配尚未就绪。|The current look isn’t ready yet.
原搭配已变更，可另存为新搭配。|The original changed. You can save this as a new look.
正在读取搭配…|Reading look…
找不到这个分享码。|Share code not found.
暂时无法读取分享码，请重试。|Couldn’t load the share code. Try again.
请输入有效的分享链接或分享码。|Enter a valid share link or code.
保存卡片图片|Save card image
无法试穿这套搭配，请重试。|Couldn’t try on this outfit. Try again.
返回换装|Back to Customizer
恢复默认外观|Reset appearance
再点一次，恢复默认外观|Click again to reset appearance
尺寸|Size
肤色预设|Skin tone presets
`.trim().split('\n').map(row => row.split('|')));

const numberedLabels = {
  '发型':'Hairstyle', '眉型':'Eyebrow Style', '眼睛颜色':'Eye Color',
  '胜利姿势':'Victory Pose', '偶像':'Idol', 'X 比赛':'X Battle',
  '角色造型':'Character Pose', '品牌':'Brand', '宣传':'Promo'
};

const languageKey = 'ink-customizer-language';
const textSources = new WeakMap();
const attributes = ['aria-label', 'title', 'placeholder', 'alt', 'content'];
const attributeSources = new WeakMap();
const languages = ['zh', 'en', 'ja', 'ko'];
const languageTags = {zh:'zh-CN', en:'en', ja:'ja', ko:'ko'};
const toggleLabels = {zh:'选择语言', en:'Choose language', ja:'言語を選ぶ', ko:'언어 선택'};
const lookNamePlaceholders = new Set(['搭配名称', strings['搭配名称'], japaneseStrings['搭配名称'], koreanStrings['搭配名称']]);
let language = 'zh';

function gearName(source) {
  const key = source.replace(/_[MF]$/, '');
  return splatoonGear[source] ?? splatoonGear[key];
}

export function catalogEnglish(item, game) {
  if (game === 'spl2' && item.englishName) return item.englishName + (item.source?.endsWith('_F') ? ' (F)' : item.source?.endsWith('_M') ? ' (M)' : '');
  const name = item.name || item.id;
  const gear = /^spl3[-:]((?:Hed|Clt|Shs)_\w+)(?::V(\d+))?$/.exec(item.id || '');
  const label = gearName(item.source || gear?.[1] || '');
  if (label) return gear?.[2] ? label + ' · Style ' + (Number(gear[2])+1) : label;
  const zh = weaponNamesZh[game + '/' + name];
  return weaponNames[zh] || englishLine(name);
}

export function bindCatalogLabel(element, item, game) {
  element.dataset.localizedModel = item.name || item.id;
  element.dataset.englishModel = catalogEnglish(item, game);
}

const headgearEnglish = {
  微调头饰:'Adjust headgear', 调整方式:'Adjustment mode',
  移动:'Move', 缩放:'Scale', 左右:'Left / right', 上下:'Up / down', 前后:'Back / forward',
  前后倾:'Tilt forward / back', 左右转:'Turn left / right', 左右倾:'Tilt side to side',
  大小:'Size', 数值:'Value', 恢复默认位置:'Reset placement',
};

function englishLine(text, element) {
  if (Object.hasOwn(headgearEnglish, text) && element?.closest('.headgear-adjustment, .headgear-toolbar')) return headgearEnglish[text];
  if (element?.closest('[data-weapon]')) return weaponNames[text] ?? strings[text] ?? text;
  const gear = (element?.dataset.id || element?.dataset.value || '').match(/^spl3:((Hed|Clt|Shs)_\w+)(?::V(\d+))?$/);
  if (gear) {
    const model = gear[1];
    const label = gearName(model) ?? strings[text];
    if (label) return gear[3] ? label + ' · Style ' + (Number(gear[3])+1) : label;
    const category = {Hed:'Headgear', Clt:'Clothing', Shs:'Shoes'}[gear[2]];
    return category + ' (' + model.slice(4) + ')';
  }
  const model = element?.closest('[data-localized-model]')?.dataset;
  if (model?.localizedModel) {
    const name = model.localizedModel;
    if (text.includes(name)) text = text.replace(name, () => model.englishModel);
  }
  if (Object.hasOwn(raidersGear, text)) return raidersGear[text];
  if (Object.hasOwn(strings, text)) return strings[text];
  const festival = /^蛮颓镇节庆 (\w+) (前半|后半)$/.exec(text);
  if (festival) return 'Splatsville Splatfest (' + festival[1] + ') · ' + (festival[2] === '前半' ? 'First Half' : 'Second Half');
  const numbered = /^(.*) ([\dA-D]{1,2})$/.exec(text);
  if (numbered && numberedLabels[numbered[1]]) return numberedLabels[numbered[1]] + ' ' + numbered[2];
  const prefixes = [['账号：','Account: '],['预览 ','Preview '],['套用到头像 ','Apply to avatar: '],
    ['请输入 # 加六位颜色值，例如','Enter # followed by six hex digits, for example'],['回复 ','Reply to '],['加载模型 ','Loading model '],['套用 ','Apply '],['删除 ','Delete '],['已生成 ','Exported '],['查看小红书','View Xiaohongshu '],['查看微信','View WeChat ']];
  for (const [zh,en] of prefixes) if (text.startsWith(zh)) return en + text.slice(zh.length).replace('完整原图，在新标签页打开','QR code (new tab)');
  if (/^(小红书|微信)二维码原图$/.test(text)) return englishLine(text.replace('二维码原图','')) + ' QR code';
  const confirmation = /^删除(项目|收藏)「(.+)」？$/.exec(text);
  if (confirmation) return 'Delete ' + (confirmation[1] === '项目' ? 'project' : 'saved look') + ' “' + confirmation[2] + '”?';
  const ink = /^墨水颜色，(.+)$/.exec(text);
  if (ink) return 'Ink color: ' + englishLine(ink[1]);
  const adjustment = /^(.+)(滑杆|数值)$/.exec(text);
  if (adjustment && Object.hasOwn(strings, adjustment[1])) return strings[adjustment[1]] + (adjustment[2] === '滑杆' ? ' slider' : ' value');
  const likes = /^(点赞|取消点赞)，(\d+) 个赞$/.exec(text);
  if (likes) return englishLine(likes[1]) + ' · ' + likes[2] + (likes[2] === '1' ? ' like' : ' likes');
  const remove = /^删除(.+)的(留言|回复)$/.exec(text);
  if (remove) return 'Delete ' + remove[1] + '’s ' + (remove[2] === '回复' ? 'reply' : 'message');
  const age = /^(\d+) (小时|分钟)前$/.exec(text);
  if (age) return new Intl.RelativeTimeFormat('en').format(-Number(age[1]), age[2] === '小时' ? 'hour' : 'minute');
  const loading = /^正在加载 (\d+) 个模型…$/.exec(text);
  if (loading) return 'Loading ' + loading[1] + (loading[1] === '1' ? ' model…' : ' models…');
  if (text === '处于浏览器离线状态') return 'Browser is offline';
  if (text.endsWith('模型库')) return englishLine(text.slice(0, -3)) + ' Model Library';
  if (text.endsWith(' 缩略图')) return text.slice(0, -4) + ' thumbnail';
  if (text.endsWith('，可拖动旋转和缩放的三维模型')) return text.split('，')[0] + ' 3D model. Drag to rotate and zoom.';
  if (text.endsWith('加载失败。')) return 'Couldn’t load ' + text.slice(0, -5).trim() + '.';
  if (text.includes(' · ')) return text.split(' · ').map(part => englishLine(part)).join(' · ');
  return text;
}

function japaneseLine(text, element) {
  if (Object.hasOwn(japaneseStrings, text)) return japaneseStrings[text];
  const age = /^(\d+) (小时|分钟)前$/.exec(text);
  if (age) return new Intl.RelativeTimeFormat('ja').format(-Number(age[1]), age[2]==='小时' ? 'hour' : 'minute');
  const likes = /^(点赞|取消点赞)，(\d+) 个赞$/.exec(text);
  if (likes) return japaneseLine(likes[1]) + '（' + likes[2] + '件）';
  const remove = /^删除(.+)的(留言|回复)$/.exec(text);
  if (remove) return remove[1] + 'さんの' + japaneseLine(remove[2]) + 'を削除';
  const confirm = /^删除(项目|收藏)「(.+)」？$/.exec(text);
  if (confirm) return japaneseLine(confirm[1]) + '「' + confirm[2] + '」を削除しますか？';
  const adjustment = /^(.+)(滑杆|数值)$/.exec(text);
  if (adjustment && Object.hasOwn(japaneseStrings, adjustment[1])) return japaneseStrings[adjustment[1]] + (adjustment[2]==='滑杆' ? 'のスライダー' : 'の数値');
  const numbered = /^(.*) ([\dA-D]{1,2})$/.exec(text);
  if (numbered && Object.hasOwn(japaneseStrings, numbered[1])) return japaneseStrings[numbered[1]] + ' ' + numbered[2];
  const workGear = /^(打工头盔|打工帽) (.+)$/.exec(text);
  if (workGear && Object.hasOwn(japaneseStrings, workGear[2])) return japaneseStrings[workGear[1]] + '（' + japaneseStrings[workGear[2]] + '）';
  const loading = /^正在加载 (\d+) 个模型…$/.exec(text);
  if (loading) return 'モデルを' + loading[1] + '件読み込み中…';
  const festival = /^蛮颓镇节庆 (\w+) (前半|后半)$/.exec(text);
  if (festival) return 'バンカラ街のフェス（' + festival[1] + '）・' + (festival[2]==='前半' ? '前半' : '後半');
  const ink = /^墨水颜色，(.+)$/.exec(text);
  if (ink) return 'インクカラー：' + japaneseLine(ink[1]);
  const gameCatalog = text.endsWith('模型库') && text.slice(0, -3);
  if (gameCatalog) return japaneseLine(gameCatalog) + 'のモデルライブラリ';
  if (text.endsWith('二维码原图')) return japaneseLine(text.slice(0,-5)) + 'のQRコード';
  const prefixes = [
    ['账号：','アカウント：'], ['回复 ','返信先：'], ['套用到头像 ','アバターに適用：'],
    ['套用 ','適用：'], ['删除 ','削除：'], ['已生成 ','出力完了：'],
  ];
  for (const [from,to] of prefixes) if (text.startsWith(from)) return to + text.slice(from.length);
  const model = element?.closest('[data-localized-model]')?.dataset;
  if (model?.localizedModel && text.includes(model.localizedModel)) {
    const label = japaneseStrings[model.localizedModel] ?? model.englishModel;
    if (text.startsWith('预览 ')) return label + 'のプレビュー';
    if (text.startsWith('加载模型 ')) return label + 'を読み込む';
    if (text.endsWith(' 缩略图')) return label + 'のサムネイル';
    if (text.endsWith('，可拖动旋转和缩放的三维模型')) return label + 'の3Dモデル。ドラッグで回転、スクロールで拡大・縮小。';
    return text.replace(model.localizedModel, () => label);
  }
  if (text.startsWith('预览 ')) return 'プレビュー：' + japaneseLine(text.slice(3));
  if (text.startsWith('加载模型 ')) return japaneseLine(text.slice(5)) + 'を読み込む';
  if (text.endsWith(' 缩略图')) return japaneseLine(text.slice(0,-4)) + 'のサムネイル';
  if (text.endsWith('加载失败。')) return japaneseLine(text.slice(0,-5).trim()) + 'を読み込めませんでした。';
  if (text.includes(' · ')) return text.split(' · ').map(part => japaneseLine(part)).join(' · ');
  return englishLine(text, element);
}

function koreanLine(text, element) {
  if (Object.hasOwn(koreanStrings, text)) return koreanStrings[text];
  const age = /^(\d+) (小时|分钟)前$/.exec(text);
  if (age) return new Intl.RelativeTimeFormat('ko').format(-Number(age[1]), age[2]==='小时' ? 'hour' : 'minute');
  const likes = /^(点赞|取消点赞)，(\d+) 个赞$/.exec(text);
  if (likes) return koreanLine(likes[1]) + ' (' + likes[2] + '개)';
  const remove = /^删除(.+)的(留言|回复)$/.exec(text);
  if (remove) return remove[1] + '님의 ' + koreanLine(remove[2]) + ' 삭제';
  const confirm = /^删除(项目|收藏)「(.+)」？$/.exec(text);
  if (confirm) return koreanLine(confirm[1]) + ' ‘' + confirm[2] + '’ 삭제를 진행할까요?';
  const adjustment = /^(.+)(滑杆|数值)$/.exec(text);
  if (adjustment && Object.hasOwn(koreanStrings, adjustment[1])) return koreanStrings[adjustment[1]] + (adjustment[2]==='滑杆' ? ' 슬라이더' : ' 값');
  const numbered = /^(.*) ([\dA-D]{1,2})$/.exec(text);
  if (numbered && Object.hasOwn(koreanStrings, numbered[1])) return koreanStrings[numbered[1]] + ' ' + numbered[2];
  const workGear = /^(打工头盔|打工帽) (.+)$/.exec(text);
  if (workGear && Object.hasOwn(koreanStrings, workGear[2])) return koreanStrings[workGear[1]] + ' (' + koreanStrings[workGear[2]] + ')';
  const loading = /^正在加载 (\d+) 个模型…$/.exec(text);
  if (loading) return '모델 ' + loading[1] + '개를 불러오는 중…';
  const progress = /^加载模型 (\d+%)$/.exec(text);
  if (progress) return '모델을 불러오는 중… ' + progress[1];
  const festival = /^蛮颓镇节庆 (\w+) (前半|后半)$/.exec(text);
  if (festival) return '카오폴리스 타운 페스티벌 (' + festival[1] + ') · ' + (festival[2]==='前半' ? '전반' : '후반');
  const ink = /^墨水颜色，(.+)$/.exec(text);
  if (ink) return '잉크 색상: ' + koreanLine(ink[1]);
  const qr = /^(查看)?(小红书|微信)(二维码原图|完整原图，在新标签页打开)$/.exec(text);
  if (qr) return koreanLine(qr[2]) + ' QR 코드' + (qr[1] ? ' 원본 보기 (새 탭)' : ' 원본');
  if (text.endsWith('模型库')) return koreanLine(text.slice(0, -3)) + ' 모델 라이브러리';
  if (text.startsWith('请输入 # 加六位颜色值，例如')) return koreanStrings['请输入 # 加六位颜色值，例如'] + ':' + text.slice('请输入 # 加六位颜色值，例如'.length);
  const prefixes = [
    ['账号：','계정: '], ['回复 ','답글 대상: '], ['套用到头像 ','프로필 사진에 적용: '],
    ['套用 ','적용: '], ['删除 ','삭제: '], ['已生成 ','내보내기 완료: ']
  ];
  for (const [from,to] of prefixes) if (text.startsWith(from)) return to + text.slice(from.length);
  const model = element?.closest('[data-localized-model]')?.dataset;
  const modelName = name => koreanStrings[name] ?? (model?.localizedModel===name ? model.englishModel : koreanLine(name));
  if (text.startsWith('预览 ')) return modelName(text.slice(3)) + ' 미리 보기';
  if (text.startsWith('加载模型 ')) return '모델 불러오기: ' + modelName(text.slice(5));
  if (text.endsWith(' 缩略图')) return modelName(text.slice(0,-4)) + ' 썸네일';
  if (text.endsWith('，可拖动旋转和缩放的三维模型')) {
    return modelName(text.split('，')[0]) + ' 3D 모델. 드래그하여 회전하고 확대·축소할 수 있습니다.';
  }
  if (model?.localizedModel && text.includes(model.localizedModel)) {
    return text.replace(model.localizedModel, () => modelName(model.localizedModel));
  }
  if (text.endsWith('加载失败。')) return '불러오지 못했습니다: ' + koreanLine(text.slice(0,-5).trim());
  if (text.includes(' · ')) return text.split(' · ').map(part => koreanLine(part)).join(' · ');
  return englishLine(text, element);
}

const lineTranslators = {en:englishLine, ja:japaneseLine, ko:koreanLine};

export function interfaceText(text) { return language==='zh' ? text : translate(text); }

function translate(source, element) {
  const localize = lineTranslators[language];
  // Keep units and the distinction between a slider and its number field on language changes.
  if (element?.id?.startsWith('headgear-')) {
    const field = /^(.+)( \((?:cm|°|%)\))( 数值)?$/.exec(source);
    if (field) return localize(field[1], element) + field[2] + (field[3] ? ' ' + localize('数值', element) : '');
  }
  return source.split('\n').map(line => {
    const text = line.trim();
    const count=/^(?:找到 (\d+) 项|共 (\d+) 件模型)$/.exec(text);
    if (count) {
      const n=count[1] || count[2];
      if (language==='en') return n + (count[1]?' result':' model') + (n==='1'?'':'s');
      if (language==='ja') return count[1] ? n+' 件' : 'モデル '+n+' 件';
      if (language==='ko') return count[1] ? '검색 결과 '+n+'개' : '모델 '+n+'개';
    }
    return text ? line.replace(text, () => localize(text, element)) : line;
  }).join('\n');
}

function skip(element) {
  return element?.closest('script, style, textarea, [contenteditable], [data-language], [data-language-notice], .credit-name, .ink-registration-reminder dd');
}

function hasTranslatedSource(text) {
  const trimmed = text.trim();
  return Object.hasOwn(japaneseStrings, trimmed) || Object.hasOwn(koreanStrings, trimmed);
}

function updateText(node) {
  if (skip(node.parentElement)) return;
  if (node.parentElement?.matches('.gb-body, .gb-author strong, [data-user-name]')) return;
  const value = node.nodeValue;
  const previous = textSources.get(node);
  const original = previous?.shown === value ? previous.original : value;
  if (!previous && !/\p{Script=Han}/u.test(original) &&
      !hasTranslatedSource(original) && !node.parentElement?.closest('[data-localized-model]')) return;
  const time = node.parentElement?.matches('time[datetime]') && original.includes('月') ? new Date(node.parentElement.dateTime) : null;
  const shown = language==='zh' ? original : time && Number.isFinite(time.valueOf())
    ? time.toLocaleDateString(languageTags[language], {month:'short',day:'numeric',...(original.includes('年') ? {year:'numeric'} : {})})
    : translate(original, node.parentElement);
  textSources.set(node, {original, shown});
  if (shown !== value) node.nodeValue = shown;
}

function updateAttributes(element) {
  if (element.matches('time[datetime]')) {
    const date = new Date(element.dateTime);
    if (Number.isFinite(date.valueOf())) {
      const title = date.toLocaleString(languageTags[language]);
      if (element.title !== title) element.title = title;
    }
    return;
  }
  if (skip(element) && !element.matches('.looks-option')) return;
  for (const attr of attributes) {
    const value = element.getAttribute(attr);
    if (value === null || attr === 'placeholder' && element.name === 'lookName' && !lookNamePlaceholders.has(value)) continue;
    const saved = attributeSources.get(element) ?? {};
    const previous = saved[attr];
    const original = previous?.shown === value ? previous.original : value;
    if (!previous && !/\p{Script=Han}/u.test(original) &&
        !hasTranslatedSource(original) && !element.closest('[data-localized-model]')) continue;
    // A saved-look name is user content. Translate only its action prefix.
    const shown = language==='zh' ? original : translate(original, element);
    saved[attr] = {original, shown};
    attributeSources.set(element, saved);
    if (shown !== value) element.setAttribute(attr, shown);
  }
}

function update(root) {
  if (root.nodeType === Node.TEXT_NODE) { updateText(root); return; }
  if (root.nodeType !== Node.ELEMENT_NODE || skip(root) && !root.matches('.looks-option')) return;
  updateAttributes(root);
  for (const element of root.querySelectorAll('[aria-label], [title], [placeholder], [alt]')) updateAttributes(element);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) updateText(walker.currentNode);
}

const switcher = findOrAddLanguageSwitcher();
const englishSections = document.querySelectorAll('.about-section[lang="en"]');
const params = new URL(location.href).searchParams;
let choice = params.get('lang');
if (!languages.includes(choice)) {
  try { choice = localStorage.getItem(languageKey); } catch {}
}
function show(next) {
  language = languages.includes(next) ? next : 'zh';
  document.documentElement.lang = languageTags[language];
  for (const section of englishSections) section.lang = ['ja','ko'].includes(language) ? language : 'en';
  if (switcher) {
    const label = toggleLabels[language];
    switcher.setAttribute('aria-label', label);
    switcher.title = label;
  }
  update(document.head.querySelector('title'));
  const description = document.head.querySelector('meta[name=description]');
  if (description) updateAttributes(description);
  update(document.body);
}
function linkAvatar() {
  const social = switcher?.closest('.site-header .social-links');
  if (!social) return;
  const avatar = social.querySelector('.ink-user-button');
  if (avatar && avatar.previousElementSibling !== switcher) avatar.before(switcher);
}
linkAvatar();
show(choice);
if (languages.includes(choice)) {
  try { localStorage.setItem(languageKey, choice); } catch {}
}
const observer = new MutationObserver(records => {
  linkAvatar();
  for (const change of records) {
    if (change.type === 'attributes') updateAttributes(change.target);
    else if (change.type === 'characterData') updateText(change.target);
    else for (const node of change.addedNodes) update(node);
  }
});
observer.observe(document.body, {subtree:true, childList:true, characterData:true, attributes:true, attributeFilter:attributes});
observer.observe(document.head.querySelector('title'), {subtree:true, childList:true, characterData:true});
// Preserve the chosen language when following an internal page link.
const rootPath = new URL('.', import.meta.url);
document.addEventListener('click', event => {
  const link = event.target.closest('a[href]');
  if (!link || link.hasAttribute('data-keep-link-language') || link.download || link.getAttribute('href').startsWith('#')) return;
  const next = new URL(link.href, location.href);
  if (next.origin !== rootPath.origin || !next.pathname.startsWith(rootPath.pathname) ||
      !(/\.html$/.test(next.pathname) || next.pathname === rootPath.pathname)) return;
  next.searchParams.set('lang', language);
  if (next.href !== link.href) link.href = next.href;
}, {capture:true});
function updateUrlLanguage() {
  const url = new URL(location.href);
  if (url.searchParams.get('lang') === language) return;
  url.searchParams.set('lang', language);
  history.replaceState(history.state, '', url);
}
// Library categories share one document and can restore older URLs via Back and Forward.
if (document.body.classList.contains('library-page')) window.addEventListener('popstate', updateUrlLanguage);
if (switcher) attachLanguagePicker(switcher, () => language, next => {
  if (next === language) return;
  show(next);
  try { localStorage.setItem(languageKey, next); } catch {}
  updateUrlLanguage();
});
