**Let admins export the member list as CSV**

As a workspace admin, I want to export every member with their role, so that I can audit access in a spreadsheet.

### Acceptance criteria

- Given I am an admin, when I click Export, then a CSV downloads.
- Given I am not an admin, when I open the members page, then the Export button is hidden.

### Open questions

- Should deactivated members be included?

### AI context

```
- The members page is in `src/pages/members/MembersPage.tsx`. The Export button would go next to the Invite button.
- `GET /api/members` already returns each member's role, but it pages at 100 members, so the export must fetch every page.
- The billing page already has a CSV export, in `src/lib/csv.ts`. Reuse it.
```
