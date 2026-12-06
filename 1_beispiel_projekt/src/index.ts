import { TodoList } from "./todo";

const list = new TodoList();
list.add("Выучить TypeScript");
const second = list.add("Написать тесты");
list.add("Попробовать Claude Code");

list.toggle(second.id);

console.log("Все задачи:");
for (const todo of list.all()) {
  console.log(`  [${todo.done ? "x" : " "}] ${todo.id}. ${todo.title}`);
}
console.log(`Осталось сделать: ${list.pending().length}`);
