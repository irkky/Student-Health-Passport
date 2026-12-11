# HealthMate · Student Health Passport

**Every student. Every grade. Thoughtful care, all in one place.**

HealthMate brings student profiles, health information, guardian contacts and annual review dates into a simple school health workspace.

## Features

| Workspace | What you can do |
| --- | --- |
| Dashboard | See student totals, review information and open recent passports. |
| Student directory | Search by name or ID; filter by grade, section or class; export records to Excel spreadsheet. |
| Registration | Add students from Nursery through Grade 12, or enter custom grade and section names with complete health profiles. |
| Health passport | View blood group, height, weight, BMI & category, date of birth / age, vision, dental health, allergies, conditions, medications and guardian contacts; print a card. |
| Emergency QR | Scan the card or enlarge it to retrieve the student's name, ID, class, blood group, emergency contact, allergies, condition and medication. |
| Record updates | Edit health details, grade, section and review dates. |
| Student deletion | Delete from a directory card or passport, with confirmation before removal. |

## Run locally

Serve this folder with VS Code Live Server, or run:

```sh
python -m http.server 8000
```

Open `http://localhost:8000`. An HTTP server is needed to load the initial records from `students.json`.

## Project files

| File | Purpose |
| --- | --- |
| `index.html` | Accessible page structure, forms and deletion dialog |
| `style.css` | Responsive sage-and-forest workspace styling |
| `script.js` | Registration, search, filters, record updates, deletion and browser storage |
| `students.json` | Fifty illustrative starter records across Nursery through Grade 12 |
| `assets/` | Logo and favicon |

## Grades and sections

Choose a suggested grade or type your own. Sections can be letters or names such as Blue or Maple. Update a student's placement through **Update Records**. Filters automatically reflect saved records. Older records with combined class values remain supported.

## Storage

Changes are saved in the current browser. Existing saved records remain compatible. Deleting every student leaves an empty directory after refresh; starter records are not automatically restored. A failed save leaves the previous records intact.

This application has no authentication, encrypted record storage, shared database or cross-device synchronization. Clearing browser storage removes saved changes. The included starter records are illustrative; the current storage architecture is not suitable for confidential medical information.

