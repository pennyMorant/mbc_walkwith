import { importBibleKnowledge } from "../modules/bible-knowledge/import_bible_knowledge.js";

await importBibleKnowledge(process.env.BIBLE_KNOWLEDGE_ASSET_DIR);
