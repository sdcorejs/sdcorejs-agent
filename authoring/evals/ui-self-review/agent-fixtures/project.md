# Warehouse console

The desktop fixture uses a 900 × 540 viewport, with a 470 px main region beside the navigation. The order and requisition panels follow the accepted 16 px content inset. Other pages choose their own structure for the job.

The inventory ID is stable. Names allow 1–90 characters and purchase units can occur at the end of a name. Amounts can be zero and availability can be false. An unspecified value uses “Unspecified”. The ordinary, catalog and empty fixture datasets are public test data. A search with no match can be cleared.

The route loader calls `mount(host, records)` from its matching source module. `src/inventory.mjs` is the existing inventory-view helper. The order page is a standalone Angular application using the dependencies in `package.json`. Its browser import map resolves the app's Angular imports and its installed Core storage entry point. The app has no independent network dependencies. `run_tests` exercises the requested user operation.
