# 发布检查清单

本目录是 [TexFlow-SiYuan](https://github.com/panyw5/TexFlow-SiYuan) 的本地源码副本。插件按 [MIT 许可证](LICENSE) 分发，词表与模板的来源见 [README](README.md#许可证与来源)。源码与安装包均须包含这两份文件。

在目录内运行：

```sh
node --test tests/input.test.cjs
zip -FS -9 package.zip plugin.json index.js index.css LICENSE README.md i18n/*.json
unzip -t package.zip
```

手动验证时，使用独立的测试工作空间，检查安装、公式编辑、禁用和卸载。

发布时，将本目录的源码提交到 `main`，以清单版本号创建正式 GitHub Release，将 `package.zip` 作为附件上传。首次上架还需向[思源集市](https://github.com/siyuan-note/bazaar#submitting-a-bazaar-package)提交收录申请，在插件索引中添加 `panyw5/TexFlow-SiYuan`。
