# NEXT PATH AI — Installation and Transfer Guide

## 1. Requirements

Install these on your Windows 10/11 computer:

- Git
- Python 3.11
- Node.js (compatible with Vite 8)
- PostgreSQL 19

pgAdmin 4 is optional.

## 2. Download the application

Open PowerShell and run:

```powershell
git clone https://github.com/sam4lgnd-beep/NextPathAI.git
cd NextPathAI
```

If the GitHub repository is private, you must first receive access from the repository owner.

## 3. Obtain the database backup

The database backup is provided separately by the project owner.

Make sure this file exists:

`database_backup\nextpathai_db.backup`

The backup is not included in the public GitHub repository because it may contain student and account data.

## 4. Automatic installation

Open PowerShell inside the project folder.

Run:

```powershell
powershell -ExecutionPolicy Bypass -File .\install.ps1
```

The installer will:

- Check required software and project files.
- Ask securely for your local PostgreSQL password.
- Create the application database.
- Restore the supplied database backup.
- Generate the backend `.env` configuration.
- Generate a secure JWT secret.
- Create the Python virtual environment.
- Install backend dependencies.
- Install frontend dependencies.

Do not close the installer until it reports that installation is complete.

The default database name is `nextpathai_db`.

## 5. Start NEXT PATH AI

After successful installation, run:

```powershell
.\start.ps1
```

The application will open in your browser.

Keep the backend and frontend processes running while using the application.

## 6. Stop NEXT PATH AI

From the project folder, run:

```powershell
.\stop.ps1
```

## 7. Important security notes

- PostgreSQL must be running before starting the application.
- Never share your PostgreSQL password.
- Never upload `backend\.env` to GitHub.
- Never upload database backups, passwords or JWT secrets to GitHub.
- Keep the database backup in a secure location.
- Do not run the installer over an existing database or configuration. It stops if the target database or backend `.env` already exists.
- If installation fails, read the error message before trying again.

## 8. Troubleshooting

If the application does not start:

1. Check that PostgreSQL is running.
2. Check that installation completed successfully.
3. Make sure ports 8000 and 5173 are not being used by another application.
4. Contact the project owner with the installation error message. Never send passwords or `.env` contents.
