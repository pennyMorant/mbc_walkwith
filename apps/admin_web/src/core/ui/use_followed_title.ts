import type { Ref } from "vue";

/** A form's title follows the content chosen beside it until it is written by hand. */
export function useFollowedTitle(form: Ref<{ title: string }>) {
  let followed = "";
  return (name: string) => {
    const title = form.value.title.trim();
    if (!title || title === followed) form.value.title = name;
    followed = name;
  };
}
