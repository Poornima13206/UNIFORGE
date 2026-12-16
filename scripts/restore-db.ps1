param(
  [Parameter(Mandatory = $true)]
  [string]$BackupFile,
  [string]$ContainerName = "ccp_postgres",
  [string]$DbUser = "college_user",
  [string]$DbName = "college_competition_db"
)

if (-not (Test-Path $BackupFile)) {
  throw "Backup file not found: $BackupFile"
}

Write-Host "Restoring $BackupFile into $ContainerName/$DbName ..."
Get-Content $BackupFile -Raw | docker exec -i $ContainerName psql -U $DbUser -d $DbName
if ($LASTEXITCODE -ne 0) {
  throw "Restore failed with exit code $LASTEXITCODE"
}
Write-Host "Restore completed successfully."
