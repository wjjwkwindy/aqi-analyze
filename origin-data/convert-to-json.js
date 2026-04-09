import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 读取 CSV 文件
const csvPath = path.join(__dirname, 'chengdu-air-quality.csv');
const outputPath = path.join(__dirname, 'chengdu-air-quality.json');

const csvContent = fs.readFileSync(csvPath, 'utf-8');
const lines = csvContent.trim().split('\n');

// 按年份分组的数据
const dataByYear = {};

// 跳过表头（第一行）
for (let i = 1; i < lines.length; i++) {
  const line = lines[i].trim();
  if (!line) continue;

  const parts = line.split(',');
  const dateStr = parts[0].trim();
  const pm25 = parts[1] ? parts[1].trim() : '';

  // 解析日期并格式化
  const dateParts = dateStr.split('/');
  const year = dateParts[0];
  const month = dateParts[1].padStart(2, '0');
  const day = dateParts[2].padStart(2, '0');
  const formattedDate = `${year}-${month}-${day}`;

  // pm25 为空则用 0
  const value = pm25 === '' ? 0 : parseInt(pm25, 10);

  // 按年份分组
  if (!dataByYear[year]) {
    dataByYear[year] = [];
  }
  dataByYear[year].push({
    day: formattedDate,
    value: value
  });
}

// 写入 JSON 文件
fs.writeFileSync(outputPath, JSON.stringify(dataByYear, null, 2));

console.log(`转换完成！输出文件：${outputPath}`);
console.log(`共处理 ${lines.length - 1} 条数据，涵盖 ${Object.keys(dataByYear).length} 个年份`);
