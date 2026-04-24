import { useState, useEffect } from 'react';
import { ConfigProvider, Card, Row, Col, Statistic, Select, Table } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import ReactECharts from 'echarts-for-react';
import echarts from './echarts';
import './App.css';

// AQI 颜色配置（与 AQI 等级说明一致）
const AQI_COLORS = {
  EXCELLENT: '#059a65', // 优 0-50
  GOOD: '#f5d223', // 良 51-100
  LIGHT_POLLUTION: '#fe9633', // 轻度污染 101-150
  MEDIUM_POLLUTION: '#ca0035', // 中度污染 151-200
  HEAVY_POLLUTION: '#970068', // 重度污染 201-300
  SERIOUS_POLLUTION: '#78003f', // 严重污染 300+
};

// AQI 等级阈值
const AQI_THRESHOLDS = {
  EXCELLENT: 50,
  GOOD: 100,
  LIGHT_POLLUTION: 150,
  MEDIUM_POLLUTION: 200,
  HEAVY_POLLUTION: 300,
};

// EPA PM2.5计算
const EPA_PM25_BREAKPOINTS = [
  { cLow: 0.0, cHigh: 9.0, aqiLow: 0, aqiHigh: 50, label: '优', category: 'Good' },
  { cLow: 9.1, cHigh: 35.4, aqiLow: 51, aqiHigh: 100, label: '良', category: 'Moderate' },
  {
    cLow: 35.5,
    cHigh: 55.4,
    aqiLow: 101,
    aqiHigh: 150,
    label: '敏感',
    category: 'Unhealthy for SG',
  },
  {
    cLow: 55.5,
    cHigh: 125.4,
    aqiLow: 151,
    aqiHigh: 200,
    label: '不健康',
    category: 'Unhealthy',
  },
  {
    cLow: 125.5,
    cHigh: 225.4,
    aqiLow: 201,
    aqiHigh: 300,
    label: '非常',
    category: 'Very Unhealthy',
  },
  {
    cLow: 225.5,
    cHigh: 325.4,
    aqiLow: 301,
    aqiHigh: 500,
    label: '有害',
    category: 'Hazardous',
  },
];

const EPA_PM25_TABLE_DATA = Array.from({ length: 201 }, (_, value) => {
  const aqi = convertPm25ToUsEpaAqi(value);
  const levelInfo = getEpaPm25LevelInfo(value);
  return {
    key: value,
    pm25: value,
    aqi,
    level: levelInfo?.label ?? '',
    category: levelInfo?.category ?? '',
  };
});

const EPA_HIGHLIGHT_PM25_VALUES = new Set([0, 10, 36, 56, 126]);

function App() {
  const [aqiData, setAqiData] = useState(null);
  const [selectedYear, setSelectedYear] = useState('2025');
  const [yearlyAverages, setYearlyAverages] = useState([]);
  const [monthlyData, setMonthlyData] = useState([]);
  const [monthTableData, setMonthTableData] = useState([]);
  const [calendarData, setCalendarData] = useState([]);

  // 加载数据
  useEffect(() => {
    fetch('/chengdu-aqi.json')
      .then((res) => res.json())
      .then((data) => {
        setAqiData(data);
        calculateYearlyAverages(data);
      });
  }, []);

  // 计算年平均
  const calculateYearlyAverages = (data) => {
    const years = Object.keys(data).sort();
    const averages = years.map((year) => {
      const days = data[year];
      // 跳过值为 0 的数据（可能为无效数据）
      const validDays = days.filter((d) => d.value !== 0);
      const total = validDays.reduce((sum, d) => sum + d.value, 0);
      const count = validDays.length;

      // 计算各 AQI 等级天数
      const levelDays = {
        excellent: 0,    // 优 0-50
        good: 0,         // 良 51-100
        light: 0,        // 轻度污染 101-150
        medium: 0,       // 中度污染 151-200
        heavy: 0,        // 重度污染 201-300
        serious: 0       // 严重污染 300+
      };
      validDays.forEach((d) => {
        const val = d.value;
        if (val <= 50) levelDays.excellent++;
        else if (val <= 100) levelDays.good++;
        else if (val <= 150) levelDays.light++;
        else if (val <= 200) levelDays.medium++;
        else if (val <= 300) levelDays.heavy++;
        else levelDays.serious++;
      });

      return {
        year,
        average: count > 0 ? (total / count).toFixed(1) : '0',
        count,
        min: validDays.length > 0 ? Math.min(...validDays.map((d) => d.value)) : 0,
        max: validDays.length > 0 ? Math.max(...validDays.map((d) => d.value)) : 0,
        levelDays,
      };
    });
    setYearlyAverages(averages);
  };

  // 计算月度数据
  useEffect(() => {
    if (!aqiData || !selectedYear) return;

    const days = aqiData[selectedYear] || [];
    const monthGroups = {};

    // 清空并重新收集日历数据（跳过值为 0 的数据）
    const calendarPoints = days
      .filter(({ value }) => value !== 0)
      .map(({ day, value }) => [day, value]);
    setCalendarData(calendarPoints);

    days.forEach(({ day, value }) => {
      // 跳过值为 0 的数据
      if (value === 0) return;
      const month = day.split('-')[1];
      if (!monthGroups[month]) {
        monthGroups[month] = [];
      }
      monthGroups[month].push(value);
    });

    const monthly = Object.entries(monthGroups)
      .map(([month, values]) => ({
        month: `${parseInt(month)}月`,
        average: (values.reduce((a, b) => a + b, 0) / values.length).toFixed(1),
        min: Math.min(...values),
        max: Math.max(...values),
        days: values.length,
      }))
      .sort((a, b) => parseInt(a.month) - parseInt(b.month));

    setMonthlyData(monthly);
    setMonthTableData(monthly);
  }, [aqiData, selectedYear]);

  if (!aqiData) {
    return <div className="loading">加载中...</div>;
  }

  // 年度平均图表数据
  const yearOption = {
    title: { text: '历年平均 AQI 对比', left: 'center' },
    tooltip: { trigger: 'axis' },
    xAxis: {
      type: 'category',
      data: yearlyAverages.map((d) => d.year),
    },
    yAxis: {
      type: 'value',
      name: 'AQI',
    },
    series: [
      {
        data: yearlyAverages.map((d) => parseFloat(d.average)),
        type: 'bar',
        itemStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: '#83bff6' },
            { offset: 1, color: '#188df0' },
          ]),
        },
      },
    ],
  };

  // 月度趋势图表数据
  const monthOption = {
    title: { text: `${selectedYear}年月度 AQI 趋势`, left: 'center' },
    tooltip: { trigger: 'axis' },
    xAxis: {
      type: 'category',
      data: monthlyData.map((d) => d.month),
    },
    yAxis: {
      type: 'value',
      name: 'AQI',
    },
    series: [
      {
        data: monthlyData.map((d) => parseFloat(d.average)),
        type: 'line',
        smooth: true,
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: 'rgba(255, 166, 0, 0.5)' },
            { offset: 1, color: 'rgba(255, 166, 0, 0)' },
          ]),
        },
        lineStyle: { color: '#ffa600', width: 3 },
        itemStyle: { color: '#ffa600' },
      },
    ],
  };

  // 表格列定义
  const columns = [
    { title: '月份', dataIndex: 'month', key: 'month' },
    {
      title: '平均 AQI',
      dataIndex: 'average',
      key: 'average',
      sorter: (a, b) => parseFloat(a.average) - parseFloat(b.average),
      render: (val) => (
        <span style={{ fontWeight: 'bold', color: getColorByAQI(val) }}>
          {val}
        </span>
      ),
    },
    { title: '最低值', dataIndex: 'min', key: 'min' },
    { title: '最高值', dataIndex: 'max', key: 'max' },
    { title: '天数', dataIndex: 'days', key: 'days' },
  ];

  // 日历热力图配置
  const calendarOption = {
    title: { text: `${selectedYear}年 AQI 日历热力图`, left: 'center', top: 5 },
    tooltip: {
      formatter: (params) => {
        return `${params.value[0]}: AQI ${params.value[1]} - ${getAQILevelText(params.value[1])}`;
      },
    },
    calendar: {
      top: 50,
      left: 30,
      right: 30,
      cellSize: ['auto', 20],
      range: selectedYear,
      itemStyle: {
        borderWidth: 2,
      },
      yearLabel: { show: false },
    },
    visualMap: {
      type: 'piecewise',
      calculable: true,
      orient: 'horizontal',
      left: 'center',
      bottom: 0,
      pieces: [
        { min: 0, max: 50, label: '优', color: AQI_COLORS.EXCELLENT },
        { min: 51, max: 100, label: '良', color: AQI_COLORS.GOOD },
        { min: 101, max: 150, label: '轻度污染', color: AQI_COLORS.LIGHT_POLLUTION },
        { min: 151, max: 200, label: '中度污染', color: AQI_COLORS.MEDIUM_POLLUTION },
        { min: 201, max: 300, label: '重度污染', color: AQI_COLORS.HEAVY_POLLUTION },
        { min: 301, label: '严重污染', color: AQI_COLORS.SERIOUS_POLLUTION }
      ]
    },
    series: [
      {
        type: 'heatmap',
        coordinateSystem: 'calendar',
        data: calendarData,
      },
    ],
  };

  return (
    <ConfigProvider locale={zhCN}>
      <div className="app">
        <h1 className="title">🌆 成都空气质量指数 (AQI) 数据分析</h1>

        {/* 年份选择器 */}
        <Card className="selector-card">
          <span className="label">选择年份：</span>
          <Select
            value={selectedYear}
            onChange={setSelectedYear}
            options={Object.keys(aqiData)
              .sort()
              .map((year) => ({
                label: `${year}年`,
                value: year,
              }))}
            size="large"
          />
        </Card>

        {/* 年度卡片 */}
        <Row gutter={[16, 16]} className="year-cards">
          {yearlyAverages.map(({ year, average, min, max, count, levelDays }) => (
            <Col xs={24} sm={12} md={8} lg={4} key={year}>
              <Card
                className={`year-card ${year === selectedYear ? 'active' : ''}`}
                onClick={() => setSelectedYear(year)}
                hoverable
              >
                <Statistic
                  title={`${year}年`}
                  value={parseFloat(average)}
                  suffix={
                    {
                      1: '优',
                      2: '良',
                      3: '轻度污染',
                      4: '中度污染',
                      5: '重度污染',
                    }[getAQILevel(average)] || '未知'
                  }
                  valueStyle={{ color: getColorByAQI(average) }}
                />
                <div className="extra-stats">
                  <span>数据：{count}天</span>
                  <span>
                    范围：{min}-{max}
                  </span>
                </div>
                <div className="level-days">
                  <span style={{ color: AQI_COLORS.EXCELLENT }}>优:{levelDays.excellent}</span>
                  <span style={{ color: AQI_COLORS.GOOD }}>良:{levelDays.good}</span>
                  <span style={{ color: AQI_COLORS.LIGHT_POLLUTION }}>轻:{levelDays.light}</span>
                  <span style={{ color: AQI_COLORS.MEDIUM_POLLUTION }}>中:{levelDays.medium}</span>
                  <span style={{ color: AQI_COLORS.HEAVY_POLLUTION }}>重:{levelDays.heavy}</span>
                  <span style={{ color: AQI_COLORS.SERIOUS_POLLUTION }}>严:{levelDays.serious}</span>
                </div>
              </Card>
            </Col>
          ))}
        </Row>

        {/* 图表 */}
        <Row gutter={[16, 16]}>
          <Col xs={24} lg={12}>
            <Card className="chart-card">
              <ReactECharts option={yearOption} style={{ height: 350 }} />
            </Card>
          </Col>
          <Col xs={24} lg={12}>
            <Card className="chart-card">
              <ReactECharts option={monthOption} style={{ height: 350 }} />
            </Card>
          </Col>
        </Row>

        {/* 月度数据表格 */}
        <Card title={`${selectedYear}年月度详细数据`} className="table-card">
          <Table
            columns={columns}
            dataSource={monthTableData}
            rowKey="month"
            pagination={false}
            size="middle"
          />
        </Card>

        {/* 日历热力图 */}
        <Card className="chart-card">
          <ReactECharts option={calendarOption} style={{ height: 280 }} />
        </Card>

        {/* AQI 说明 */}
        <Card title="AQI 等级说明" className="legend-card">
          <Row gutter={[16, 8]}>
            <Col>
              <span
                className="legend-item"
                style={{ background: AQI_COLORS.EXCELLENT }}
              >
                0-50 优
              </span>
            </Col>
            <Col>
              <span
                className="legend-item"
                style={{ background: AQI_COLORS.GOOD }}
              >
                51-100 良
              </span>
            </Col>
            <Col>
              <span
                className="legend-item"
                style={{ background: AQI_COLORS.LIGHT_POLLUTION }}
              >
                101-150 轻度污染
              </span>
            </Col>
            <Col>
              <span
                className="legend-item"
                style={{ background: AQI_COLORS.MEDIUM_POLLUTION }}
              >
                151-200 中度污染
              </span>
            </Col>
            <Col>
              <span
                className="legend-item"
                style={{ background: AQI_COLORS.HEAVY_POLLUTION }}
              >
                201-300 重度污染
              </span>
            </Col>
            <Col>
              <span
                className="legend-item"
                style={{ background: AQI_COLORS.SERIOUS_POLLUTION }}
              >
                300+ 严重污染
              </span>
            </Col>
          </Row>
        </Card>

        <Card
          title="美国 EPA PM2.5 与 AQI 换算表"
          extra={<span className="epa-note">按 EPA 2024-02-07 新标准，展示 0-200 μg/m³</span>}
          className="table-card"
        >
          <div className="epa-grid">
            {EPA_PM25_TABLE_DATA.map(({ key, pm25, aqi, level, category }) => (
              <div
                key={key}
                className={`epa-grid-item ${
                  EPA_HIGHLIGHT_PM25_VALUES.has(pm25) ? 'epa-grid-item-highlight' : ''
                }`}
              >
                <span className="epa-grid-pm">{pm25}</span>
                <span className="epa-grid-arrow">→</span>
                <span
                  className="epa-grid-aqi"
                  style={{ color: getColorByAQI(aqi) }}
                >
                  {aqi}
                </span>
                <span
                  className="epa-grid-level"
                  style={{ color: getColorByAQI(aqi) }}
                  title={category}
                >
                  {level}
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </ConfigProvider>
  );
}

// 换算pm2.5浓度到Aqi
function convertPm25ToUsEpaAqi(pm25) {
  const truncated = Math.floor(pm25 * 10) / 10;
  const breakpoint = EPA_PM25_BREAKPOINTS.find(
    ({ cLow, cHigh }) => truncated >= cLow && truncated <= cHigh,
  );

  if (!breakpoint) {
    return null;
  }

  const { cLow, cHigh, aqiLow, aqiHigh } = breakpoint;
  return Math.round(
    ((aqiHigh - aqiLow) / (cHigh - cLow)) * (truncated - cLow) + aqiLow,
  );
}

function getEpaPm25LevelInfo(pm25) {
  const truncated = Math.floor(pm25 * 10) / 10;
  return (
    EPA_PM25_BREAKPOINTS.find(
      ({ cLow, cHigh }) => truncated >= cLow && truncated <= cHigh,
    ) || null
  );
}

// 根据 AQI 值获取颜色（与 AQI 等级说明一致）
function getColorByAQI(aqi) {
  const val = parseFloat(aqi);
  if (val <= AQI_THRESHOLDS.EXCELLENT) return AQI_COLORS.EXCELLENT;
  if (val <= AQI_THRESHOLDS.GOOD) return AQI_COLORS.GOOD;
  if (val <= AQI_THRESHOLDS.LIGHT_POLLUTION) return AQI_COLORS.LIGHT_POLLUTION;
  if (val <= AQI_THRESHOLDS.MEDIUM_POLLUTION)
    return AQI_COLORS.MEDIUM_POLLUTION;
  if (val <= AQI_THRESHOLDS.HEAVY_POLLUTION) return AQI_COLORS.HEAVY_POLLUTION;
  return AQI_COLORS.SERIOUS_POLLUTION;
}

// 获取 AQI 等级
function getAQILevel(aqi) {
  const val = parseFloat(aqi);
  if (val <= AQI_THRESHOLDS.EXCELLENT) return '1';
  if (val <= AQI_THRESHOLDS.GOOD) return '2';
  if (val <= AQI_THRESHOLDS.LIGHT_POLLUTION) return '3';
  if (val <= AQI_THRESHOLDS.MEDIUM_POLLUTION) return '4';
  if (val <= AQI_THRESHOLDS.HEAVY_POLLUTION) return '5';
  return '6';
}

// 获取 AQI 等级文字描述
function getAQILevelText(aqi) {
  const val = parseFloat(aqi);
  if (val <= AQI_THRESHOLDS.EXCELLENT) return '优';
  if (val <= AQI_THRESHOLDS.GOOD) return '良';
  if (val <= AQI_THRESHOLDS.LIGHT_POLLUTION) return '轻度污染';
  if (val <= AQI_THRESHOLDS.MEDIUM_POLLUTION) return '中度污染';
  if (val <= AQI_THRESHOLDS.HEAVY_POLLUTION) return '重度污染';
  return '严重污染';
}

export default App;
