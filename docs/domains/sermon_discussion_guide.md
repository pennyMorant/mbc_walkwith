# Sermon Discussion Guide Domain

状态：已接入

## Purpose

定义讲道讨论题、行动、祷告和个人回应的共享规则。

## Source Of Truth

后端 sermon discussion guide repository。讲道本体归 sermon repository。

## Rules

- 一篇讲道最多一份讨论题；它随讲道公开和隐藏，没有自己的状态或受众。
- 问题、行动、祷告各最多 50 条；问题和行动的 id 在各自列表里唯一。
- 改动用读到的 revision 保存，不覆盖别人刚保存的内容。
- 个人回应只有本人可见，后台没有读取入口。
- 每次保存有审计，审计里没有文字。

## Used By

- sermon publishing。
- group ministry（小组材料）。
