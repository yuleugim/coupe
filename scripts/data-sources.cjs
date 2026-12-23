const path = require("node:path");

const root = path.resolve(__dirname, "..");
const dataDir = path.join(root, "src/data");
const cacheDir = path.join(root, ".cache");

// Every source is pinned to one commit and only the listed paths are downloaded.
const barAssistant = {
  id: "bar-assistant",
  name: "Bar Assistant",
  pinPath: path.join(dataDir, "bar-assistant-source.json"),
  licenseNotice: path.join(dataDir, "bar-assistant-LICENSE.txt"),
  cacheRoot: path.join(cacheDir, "bar-assistant"),
  folderVariable: "BAR_ASSISTANT_DATA_DIR",
  sparsePaths: ["/LICENSE", "/data/cocktails/*/data.json", "/data/ingredients/*/data.json"]
};

const indexotica = {
  id: "indexotica",
  name: "Indexotica",
  pinPath: path.join(dataDir, "indexotica-source.json"),
  licenseNotice: path.join(root, "LICENSE"),
  cacheRoot: path.join(cacheDir, "indexotica"),
  folderVariable: "INDEXOTICA_DATA_DIR",
  sparsePaths: [
    "/LICENSE",
    "/packages/data/data/recipes/",
    "/packages/data/data/ingredients/",
    "/packages/data/data/categories/"
  ]
};

module.exports = { barAssistant, dataDir, indexotica, root, sources: [barAssistant, indexotica] };
