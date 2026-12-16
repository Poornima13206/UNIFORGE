param(
  [string]$BackupDir = ".\backups",
  [string]$ContainerName = "ccp_postgres",
  [string]$DbUser = "college_user",
  [string]$DbName = "college_competition_db"
)

New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null
$Timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$BackupFile = Join-Path $BackupDir "ccp_backup_$Timestamp.sql"

Write-Host "Creating PostgreSQL backup at $BackupFile ..."
docker exec $ContainerName pg_dump -U $DbUser -d $DbName --clean --if-exists > $BackupFile
if ($LASTEXITCODE -ne 0) {
  throw "Backup failed with exit code $LASTEXITCODE"
}
Write-Host "Backup completed successfully: $BackupFile"
