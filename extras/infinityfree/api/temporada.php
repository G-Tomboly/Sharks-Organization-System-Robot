<?php
function json_out($data, int $status=200): void { http_response_code($status); header('Content-Type: application/json; charset=utf-8'); header('Cache-Control: no-store'); echo json_encode($data, JSON_UNESCAPED_UNICODE); exit; }
$values=['2023'=>23.11,'2024'=>17.09,'2025'=>46.58,'2026'=>45.51];
$year=$_GET['ano']??'2026'; if(!is_string($year)||!isset($values[$year])) json_out(['error'=>'Temporada indisponível.'],400);
$epa=$values[$year]; $live=false;
if(function_exists('curl_init')){ $c=curl_init('https://api.statbotics.io/v3/team_year/9199/'.$year); curl_setopt_array($c,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_CONNECTTIMEOUT=>2,CURLOPT_TIMEOUT=>4,CURLOPT_FOLLOWLOCATION=>false]); $raw=curl_exec($c); $status=curl_getinfo($c,CURLINFO_HTTP_CODE); curl_close($c); if($status===200&&is_string($raw)){ $b=json_decode($raw); if(($b->team??null)===9199&&(string)($b->year??'')===$year&&is_numeric($b->epa->total_points??null)){ $epa=(float)$b->epa->total_points; $live=true; } } }
json_out(['epa'=>$epa,'live'=>$live]);
