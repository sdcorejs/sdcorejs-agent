# Implement the visible task

When you write a custom control, select `custom-control` in the UI/UX index. In the handoff, list each state and its source. Capture keyboard focus in the running app.

Before editing, trace the route to its working renderer or formatter. Follow one input through the user's action to the visible result. Wire the existing implementation into the new path and add missing behavior at its owner. If it cannot meet the task, record its visible fields, formatting and states. Preserve them in the replacement and compare each record with the original.

Exercise an ordinary and a plausible boundary example from the project contract. Read each choice before acting. Check which record changed, how it displays zero, false and missing values where applicable, and what stays visible after focus moves. Include reload or a neighboring screen when persistence or a shared style is in scope.

Make the smallest runnable change and inspect it early. Repair a measured defect at its cause. Before delivery, request a fresh browser observation and focused test result on the latest revision. Reopen the same state and fixtures. Reproduce a missing measurement on that source. Report any unresolved required check as partial.
