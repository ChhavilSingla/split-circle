# Split Circle

[Live demo](https://chhavilsingla.github.io/split-circle/)

Track a shared flat or trip in rupees. Enter the full bill and use Add payer for each contribution. The last payer covers the remainder automatically until you edit that amount. Divide equally allocates odd paise in row order. Enter the people sharing the cost separately or use Include all payers. Choose equal shares or enter exact amounts. Both sides must match the total. The preview shows only this bill, while the dashboard nets all expenses and settlements. Older single-payer records still work. Exact shares are stored in integer paise in alphabetical participant order. Use unique nicknames. Names ignore case and surrounding spaces. The workspace represents one group.

Amounts are rounded to integer paise. Alphabetically earlier participants absorb any indivisible remainder. The ledger credits payers, debits participants, then matches debtors and creditors until balances reach zero. This greedy method does not guarantee the fewest transfers. Record payment confirms the selected transfer and recalculates balances without increasing spending. It never moves money. Undo payment removes an incorrect settlement.

### Example development prompt

Split ₹100 between three participants without losing a paise. Show that the ledger sums to zero and replay all recommended payments to verify that spending stays unchanged.

## Running the app

The responsive HTML, CSS and JavaScript demo uses localStorage. Try the sample data in an empty workspace. Edit or remove individual entries. There is no import or cross-device sync.

For the optional Python 3 and SQLite version, clone or download the repository, open its folder in a terminal and run:

```sh
python server.py
```

Visit http://127.0.0.1:8080/ exactly. Stop with Ctrl+C. Run one project at a time. The loopback server stores a single-user JSON snapshot in data.sqlite using parameterized SQL. Use one tab at a time. The latest save wins. Browser storage on the demo is separate from the local server. Keep the database private and use synthetic data for demos. This is not a hosted multi-user service.

## Verification

Run `node --test` with Node.js 22 or newer. The GitHub Actions workflow checks Python and JavaScript syntax, runs logic tests and packages static assets. GitHub Pages serves the root of main. The interface is in app.js and the tested domain logic is in logic.js. Built with AI coding assistance. Example prompts are reproducible design exercises.

## Split methods


- List only the participants sharing the bill. Payers can be outside the split.
- Percentages must sum to 100. Ratio weights are relative. Both accept two decimal places. Leftover paise go to the largest fractional remainders with alphabetical tie-breaking.
- Adjustments are extras or discounts in rupees. For ₹2,600 with B paying ₹100 extra, divide ₹2,500 by five and add ₹100 to B.
- Enter a negative total for refunds and positive amounts received. Refunds reduce category and overall expense totals.
- Settle up records an actual person-to-person repayment of any amount. It updates balances without affecting spending or sending money.

The five-person test fixture has ₹40,450 net expenses. A receives ₹6,366.66 and D receives ₹5,100. B owes ₹2,283.33, C owes ₹3,483.33 and E owes ₹5,700.

## Reading the dashboard

- Activity groups the latest five entries under totals for all matching records. Hover over a slice or focus a category to preview its percentage of the ring. Search or select a chart category to narrow the totals. Expand an entry to see shares and actions, or show all entries for the full history.
- Select Custom in the Category menu to type a label. Existing labels are retained when editing.
- Select a name in Balances for the individual bills, refunds, payments and suggested transfers. The outstanding balance equals net contributions minus net shares plus payments sent minus payments received. A positive balance means the member should receive money. Search filters only affect Activity.
