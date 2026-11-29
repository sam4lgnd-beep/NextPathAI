

\# NEXT PATH AI — Installation and Transfer Guide



\## 1. Requirements



Install these on the new laptop:



\- Git

\- Python 3.11

\- Node.js (compatible with Vite 8)

\- PostgreSQL 19



pgAdmin 4 is optional.



\## 2. Download the application



Open PowerShell and run:



```powershell

git clone https://github.com/sam4lgnd-beep/NextPathAI.git

cd NextPathAI

```



\## 3. Restore the database



1\. Install PostgreSQL 19.

2\. Create an empty database named `nextpathai\_db`.

3\. Copy the supplied `nextpathai\_db.backup` file to the new laptop.



Restore it using this command, replacing the backup path:



```powershell

\& "C:\\Program Files\\PostgreSQL\\19\\bin\\pg\_restore.exe" -h localhost -p 5432 -U postgres -d nextpathai\_db --no-owner --no-privileges "PATH\_TO\\nextpathai\_db.backup"

```



The database must be empty before restoring.



\## 4. Configure the backend



From the project root:



```powershell

Copy-Item backend\\.env.example backend\\.env

notepad backend\\.env

```



Enter the local PostgreSQL details:



\- DB\_HOST=localhost

\- DB\_PORT=5432

\- DB\_NAME=nextpathai\_db

\- DB\_USER=postgres

\- DB\_PASSWORD=your\_local\_postgres\_password

\- JWT\_SECRET=your\_own\_long\_random\_secret



Generate a secure JWT secret:



```powershell

python -c "import secrets; print(secrets.token\_urlsafe(48))"

```



Save the `.env` file. Never upload it to GitHub.



\## 5. Install backend dependencies



From the project root:



```powershell

python -m venv backend\\.venv

backend\\.venv\\Scripts\\Activate.ps1

python -m pip install --upgrade pip

pip install -r backend\\requirements.txt

```



\## 6. Install frontend dependencies



From the project root:



```powershell

cd frontend

npm ci

cd ..

```



\## 7. Start the application



From the project root, run:



```powershell

powershell -ExecutionPolicy Bypass -File .\\start.ps1

```



This starts both the backend and frontend and opens the application in your browser.



Keep the backend and frontend processes running while using the application.



\## 8. Stop the application



Run this from the project root in another PowerShell window:



```powershell

powershell -ExecutionPolicy Bypass -File .\\stop.ps1

```



\## 9. Important notes



\- PostgreSQL must be running before starting NEXT PATH AI.

\- Both backend and frontend must be running while using the application.

\- The application uses the backend at `http://127.0.0.1:8000`.

\- Keep the database backup private because it may contain student and account data.

\- Never upload `.env`, database backups, passwords, or JWT secrets to GitHub.

\- Do not restore the backup over a database containing data you want to keep.



