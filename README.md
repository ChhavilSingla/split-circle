# Split Circle

[Live demo](https://chhavilsingla.github.io/split-circle/)

Track a shared flat or trip in rupees. Enter one payer and a comma-separated list of people sharing each bill. Include the payer if they also share the cost. Use unique nicknames. Names ignore case and surrounding spaces. The workspace represents one group.

Amounts are rounded to integer paise. Alphabetically earlier participants absorb any indivisible remainder. The ledger credits payers, debits participants, then matches debtors and creditors until balances reach zero. This greedy method does not guarantee the fewest transfers. Record settlement confirms the first suggested payment and recalculates balances without increasing spending. It never moves money. Undo payment removes an incorrect settlement.

### Example development prompt

Split ₹100 between three participants without losing a paise. Show that the ledger sums to zero and replay all recommended payments to verify that spending stays unchanged.

## Running the app

The responsive HTML, CSS and JavaScript demo uses localStorage. Try the sample data in an empty workspace. Edit or remove individual entries and export JSON for an offline record. There is no import or cross-device sync.

For the optional Python 3 and SQLite version, clone or download the repository, open its folder in a terminal and run:

```sh
python server.py
```

Visit http://127.0.0.1:8080/ exactly. Stop with Ctrl+C. Run one project at a time. The loopback server stores a single-user JSON snapshot in data.sqlite using parameterized SQL. Use one tab at a time. The latest save wins. Browser storage on the demo is separate from the local server. Keep the database private and use synthetic data for demos. This is not a hosted multi-user service.

## Verification

Run `node --test` with Node.js 22 or newer. The GitHub Actions workflow checks Python and JavaScript syntax, runs logic tests and packages static assets. GitHub Pages serves the root of main. The interface is in app.js and the tested domain logic is in logic.js. Built with AI coding assistance. Example prompts are reproducible design exercises.
