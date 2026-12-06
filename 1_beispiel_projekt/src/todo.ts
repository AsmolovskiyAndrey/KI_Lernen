export interface Todo {
  id: number;
  title: string;
  done: boolean;
}

export class TodoList {
  private todos: Todo[] = [];
  private nextId = 1;

  add(title: string): Todo {
    const trimmed = title.trim();
    if (!trimmed) {
      throw new Error("Название задачи не может быть пустым");
    }
    const todo: Todo = { id: this.nextId++, title: trimmed, done: false };
    this.todos.push(todo);
    return todo;
  }

  toggle(id: number): Todo {
    const todo = this.todos.find((t) => t.id === id);
    if (!todo) {
      throw new Error(`Задача с id ${id} не найдена`);
    }
    todo.done = !todo.done;
    return todo;
  }

  remove(id: number): boolean {
    const before = this.todos.length;
    this.todos = this.todos.filter((t) => t.id !== id);
    return this.todos.length < before;
  }

  all(): Todo[] {
    return [...this.todos];
  }

  pending(): Todo[] {
    return this.todos.filter((t) => !t.done);
  }
}
