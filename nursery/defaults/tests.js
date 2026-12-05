// Sour tests for the component. Press Ctrl/Cmd+Enter (or the checklist button) to run them.
// `component` is your live component inside the test frame:
//   component.root                the element your markup is rendered into
//   component.render(props)       render again with other props (no argument: the starter props from the Data tab)
//   component.state               the current state (actions change it)
//   await component.confirm(true|false)   answer a data-confirm dialog
// Tests start from the Data tab props every time.

describe("data grid", function () {
  it("shows one row per fruit", function () {
    expect(component.root.querySelectorAll("tbody tr")).toHaveLength(3);
  });

  it("marks a row as selected when it is clicked", function () {
    click(component.root.querySelector('tbody tr[data-id="2"]'));
    expect(component.root.querySelector("tr.is-selected").dataset.id).toBe("2");
    expect(component.root.textContent).toContain("Selected row: 2");
  });

  it("reverses the order when the same column is sorted twice", function () {
    var firstName = function () { return component.root.querySelector("tbody tr td:nth-child(2)").textContent; };
    expect(firstName()).toBe("Apples");
    click(component.root.querySelector('[data-action="grid.sort"][data-col="name"]'));
    expect(firstName()).toBe("Cherries");
  });

  it("removes a row after the confirmation", async function () {
    click(component.root.querySelector('[data-action="grid.remove"][data-id="1"]'));
    await component.confirm(true);
    expect(component.root.querySelectorAll("tbody tr")).toHaveLength(2);
  });

  it("escapes text coming from props", function () {
    var props = component.props;
    props.rows = [{ id: "9", name: "<b>Plums</b>", price: 4 }];
    component.render(props);
    expect(component.root.querySelector("tbody b")).toBeNull();
  });
});
