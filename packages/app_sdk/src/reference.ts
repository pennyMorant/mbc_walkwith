import type { JsonSchema, openApiDocument } from "./openapi.js";
import { operationId } from "./openapi.js";
import { sdkErrors, sdkGenericErrorCodes } from "./errors.js";
import { sdkOperations } from "./index.js";
import type { SdkOperation } from "./operation.js";

type Document = ReturnType<typeof openApiDocument>;

const accessText = {
  public: "不用登录",
  optional_member: "访客和会友都可以",
  member: "必须登录"
} as const;

/** The reference for people, one file for a group of requests. */
export function referenceFiles(document: Document): Record<string, string> {
  const schemas = document.components.schemas;
  const groups = [...new Set(sdkOperations.map(({ group }) => group))];
  const files = Object.fromEntries(
    groups.map((group, index) => [
      groupFile(index),
      groupPage(group, schemas, document)
    ])
  );
  files["README.md"] = [
    "# 接口参考",
    "",
    "由 `bun run generate` 生成，不要手改。使用方法先看 [SDK 指南](../README.md)。",
    "",
    ...groups.map((group, index) => {
      const count = sdkOperations.filter((item) => item.group === group).length;
      return `- [${group}](${groupFile(index)})（${count} 个）`;
    }),
    "- [错误码](errors.md)",
    ""
  ].join("\n");
  files["errors.md"] = errorPage();
  return files;
}

const fileNames = [
  "account",
  "notifications",
  "directory",
  "giving_records",
  "life",
  "ministry",
  "care",
  "sermons",
  "bible",
  "church",
  "website_giving"
];

function groupFile(index: number) {
  const name = fileNames[index];
  if (!name) throw new Error("Name the new group's file in reference.ts.");
  return `${name}.md`;
}

function groupPage(
  group: string,
  schemas: Record<string, JsonSchema>,
  document: Document
) {
  const items = sdkOperations.filter((item) => item.group === group);
  const shown = new Set<string>();
  const parts = [
    `# ${group}`,
    "",
    "由 `bun run generate` 生成，不要手改。",
    "",
    "| 请求 | 用途 | 登录 |",
    "| --- | --- | --- |",
    ...items.map(
      (item) =>
        `| [\`${item.route}\`](#${operationId(item.route).toLowerCase()}) | ${item.summary} | ${accessText[item.access]} |`
    ),
    ""
  ];
  for (const item of items) parts.push(...operationPart(item, document, schemas, shown));
  if (shown.size > 0) {
    parts.push("## 数据结构", "");
    // Shapes used by shapes join while they are written.
    for (const name of shown) {
      parts.push(`### ${name}`, "", ...shapePart(schemas[name]!, schemas, shown), "");
    }
  }
  return `${parts.join("\n").trimEnd()}\n`;
}

function operationPart(
  item: SdkOperation,
  document: Document,
  schemas: Record<string, JsonSchema>,
  shown: Set<string>
) {
  const [method, path] = item.route.split(" ") as [string, string];
  const entry = document.paths[path.replace(/:(\w+)/g, "{$1}")]![
    method.toLowerCase()
  ] as {
    parameters: Array<{ name: string; in: string; required?: boolean; schema: JsonSchema }>;
    requestBody?: { content: Record<string, { schema: JsonSchema }> };
    responses: { "200": { content: Record<string, { schema: JsonSchema }> } };
  };
  const lines = [
    `## ${operationId(item.route)}`,
    "",
    `\`${item.route}\` · ${accessText[item.access]}`,
    "",
    `${item.summary}。`,
    ""
  ];
  if (item.notes) lines.push(item.notes, "");
  const query = entry.parameters.filter((parameter) => parameter.in === "query");
  if (query.length > 0) {
    lines.push("查询参数：", "", "| 名称 | 类型 | 必填 |", "| --- | --- | --- |");
    for (const { name, required, schema } of query) {
      lines.push(`| \`${name}\` | ${typeText(schema, shown)} | ${required ? "是" : ""} |`);
    }
    lines.push("");
  }
  const headers = [
    item.localized && "`accept-language` 决定内容语言",
    item.guestIdentity && "访客要带 `x-external-user-id`"
  ].filter(Boolean);
  if (headers.length > 0) lines.push(`请求头：${headers.join("；")}。`, "");
  const body = entry.requestBody?.content["application/json"]?.schema;
  if (body) lines.push("发送：", "", ...shapePart(body, schemas, shown), "");
  if (item.response) {
    const answer = entry.responses["200"].content["application/json"]!.schema;
    lines.push(
      "`data`：",
      "",
      ...shapePart(answer.properties!.data!, schemas, shown),
      ""
    );
  } else {
    lines.push(`回答是文件（\`${item.file}\`），不是 JSON。`, "");
  }
  return lines;
}

/** A named shape by name, an object field by field, else its type. */
function shapePart(
  schema: JsonSchema,
  schemas: Record<string, JsonSchema>,
  shown: Set<string>
): string[] {
  const fields = Object.entries(schema.properties ?? {});
  if (fields.length === 0) return [typeText(schema, shown)];
  return [
    "| 字段 | 类型 | 必有 |",
    "| --- | --- | --- |",
    ...fields.map(
      ([name, field]) =>
        `| \`${name}\` | ${typeText(field, shown)} | ${schema.required?.includes(name) ? "是" : ""} |`
    )
  ];
}

function typeText(schema: JsonSchema, shown: Set<string>): string {
  if (schema.$ref) {
    const name = schema.$ref.replace("#/components/schemas/", "");
    shown.add(name);
    return `[${name}](#${name.toLowerCase()})${defaultText(schema)}`;
  }
  if (schema.const !== undefined) return `\`${JSON.stringify(schema.const)}\``;
  if (schema.enum) return schema.enum.map((value) => `\`${String(value)}\``).join("、");
  const options = schema.anyOf ?? (schema.oneOf as JsonSchema[] | undefined);
  if (options) return options.map((option) => typeText(option, shown)).join(" 或 ");
  if (schema.allOf) return schema.allOf.map((part) => typeText(part, shown)).join(" 且 ");
  if (Array.isArray(schema.type)) {
    return schema.type.map((type) => typeText({ ...schema, type }, shown)).join(" 或 ");
  }
  switch (schema.type) {
    case "null":
      return "空";
    case "boolean":
      return `是或否${defaultText(schema)}`;
    case "array":
      return `列表：${typeText(schema.items ?? {}, shown)}`;
    case "integer":
    case "number":
      return `${schema.type === "integer" ? "整数" : "数字"}${rangeText(schema)}${defaultText(schema)}`;
    case "string":
      return `文字${stringText(schema)}${defaultText(schema)}`;
    case "object": {
      const fields = Object.entries(schema.properties ?? {});
      return fields.length > 0
        ? `{ ${fields.map(([name, field]) => `\`${name}\`: ${typeText(field, shown)}`).join("；")} }`
        : "对象";
    }
    default:
      return "任意";
  }
}

function stringText(schema: JsonSchema) {
  const formats: Record<string, string> = {
    "date-time": "时间",
    date: "日期",
    email: "邮箱",
    uuid: "UUID",
    uri: "网址"
  };
  const parts = [
    formats[String(schema.format)],
    schema.minLength ? `至少 ${schema.minLength} 字` : "",
    schema.maxLength ? `最多 ${schema.maxLength} 字` : ""
  ].filter(Boolean);
  return parts.length > 0 ? `（${parts.join("，")}）` : "";
}

function rangeText(schema: JsonSchema) {
  const low = schema.minimum ?? schema.exclusiveMinimum;
  const parts = [
    low !== undefined ? `${schema.minimum === undefined ? "大于" : "不小于"} ${low}` : "",
    schema.maximum !== undefined ? `不大于 ${schema.maximum}` : ""
  ].filter(Boolean);
  return parts.length > 0 ? `（${parts.join("，")}）` : "";
}

function defaultText(schema: JsonSchema) {
  return schema.default === undefined || schema.default === ""
    ? ""
    : `，默认 \`${JSON.stringify(schema.default)}\``;
}

function errorPage() {
  return [
    "# 错误码",
    "",
    "由 `bun run generate` 生成，不要手改。处理办法先看 [SDK 指南](../README.md#出错时)。",
    "",
    "| 错误码 | 状态 | 意思 | 客户端怎么做 |",
    "| --- | --- | --- | --- |",
    ...sdkErrors.map(
      ({ code, status, meaning, action }) =>
        `| \`${code}\` | ${status} | ${meaning} | ${action} |`
    ),
    "",
    "下面这些不是某项功能给出的，显示页面自己的通用提示：",
    "",
    sdkGenericErrorCodes.map((code) => `\`${code}\``).join("、"),
    ""
  ].join("\n");
}
