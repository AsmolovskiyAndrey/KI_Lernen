import { test } from "node:test";
import assert from "node:assert/strict";
import { TodoList } from "../src/todo";

test("add создаёт задачу с id и done=false", () => {
  const list = new TodoList();
  const todo = list.add("  Купить молоко  ");
  assert.deepEqual(todo, { id: 1, title: "Купить молоко", done: false });
});

test("add не принимает пустое название", () => {
  const list = new TodoList();
  assert.throws(() => list.add("   "));
});

test("toggle переключает статус", () => {
  const list = new TodoList();
  const todo = list.add("Задача");
  assert.equal(list.toggle(todo.id).done, true);
  assert.equal(list.toggle(todo.id).done, false);
});

test("remove удаляет задачу", () => {
  const list = new TodoList();
  const todo = list.add("Задача");
  assert.equal(list.remove(todo.id), true);
  assert.equal(list.remove(todo.id), false);
  assert.equal(list.all().length, 0);
});

test("pending возвращает только невыполненные", () => {
  const list = new TodoList();
  list.add("A");
  const b = list.add("B");
  list.toggle(b.id);
  assert.deepEqual(
    list.pending().map((t) => t.title),
    ["A"]
  );
});
