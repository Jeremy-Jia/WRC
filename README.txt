荒线拉力 / WILDLINE RALLY 0.2.0

原创 3D 越野拉力赛车原型。三条虚构赛段均为有起终点的离线单人计时赛。

松林晨雾    约 1.43 km，干燥碎石
赤岩峡谷    约 1.63 km，松散砂土
高山雪线    约 1.26 km，压实积雪

玩法

手机横屏，左手转向，右手控制油门、制动和手刹。长按制动可以倒车。
在选关的「设置 → 触控布局 → 调整按键」或比赛暂停后的「触控布局」拖动按键。
点选按键可单独调整大小。保存后生效，布局会保存在本机，也可恢复默认。
键盘支持 WASD 或方向键，空格手刹，C 切换视角，R 复位，Esc 暂停。
依次通过 6 个检查点。复位回到最近一次有效检查点，加罚 3 秒。
完赛后按赛段保存个人最佳成绩。两种画质可在设置里切换。

Android

APK 适用于 Android 8.0（API 26）及以上，需要支持 WebGL 2 的 GPU 和 Android System WebView。
运行时不需要联网。Android 封装通过本地资源加载实时 Three.js 渲染程序。
安装包使用开发签名。要在同一设备上覆盖安装后续自建版本，需沿用同一签名证书。

构建

需要 Node.js、npm、JDK 17、Android API 34 的 android.jar 和 Build Tools 34。
在源码目录执行 npm ci，然后运行以下命令生成网页版。

  npm run build

在 Windows PowerShell 中运行以下命令生成 APK。将两个路径替换为本机 SDK 路径。

  .\build-android.ps1 -PlatformJar 'C:\Android\Sdk\platforms\android-34\android.jar' -BuildTools 'C:\Android\Sdk\build-tools\34.0.0'

如需生成可用 Chrome 直接打开的单文件版，可在源码目录运行以下命令。

  node build-web.mjs dist Wildline-Rally.html

素材

assets 中的选关图、树木和地表贴图由内置 imagegen 生成，赛车模型、赛道和布景由源码生成。
Three.js 许可随构建产物内含。制作提示见 ASSET-PROMPTS.txt。
