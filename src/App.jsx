import { useState, useEffect } from 'react'
import { ConfigProvider, Card, Row, Col, Statistic, Select, Table } from 'antd'
import zhCN from 'antd/locale/zh_CN'
import ReactECharts from 'echarts-for-react'
import echarts from './echarts'
import './App.css'

function App() {
  const [aqiData, setAqiData] = useState(null)
  const [selectedYear, setSelectedYear] = useState('2025')
  const [yearlyAverages, setYearlyAverages] = useState([])
  const [monthlyData, setMonthlyData] = useState([])
  const [monthTableData, setMonthTableData] = useState([])

  // 加载数据
  useEffect(() => {
    fetch('/chengdu-aqi.json')
      .then(res => res.json())
      .then(data => {
        setAqiData(data)
        calculateYearlyAverages(data)
      })
  }, [])

  // 计算年平均
  const calculateYearlyAverages = (data) => {
    const years = Object.keys(data).sort()
    const averages = years.map(year => {
      const days = data[year]
      const total = days.reduce((sum, d) => sum + d.value, 0)
      const count = days.length
      return {
        year,
        average: (total / count).toFixed(1),
        count,
        min: Math.min(...days.map(d => d.value)),
        max: Math.max(...days.map(d => d.value))
      }
    })
    setYearlyAverages(averages)
  }

  // 计算月度数据
  useEffect(() => {
    if (!aqiData || !selectedYear) return

    const days = aqiData[selectedYear] || []
    const monthGroups = {}

    days.forEach(({ day, value }) => {
      const month = day.split('-')[1]
      if (!monthGroups[month]) {
        monthGroups[month] = []
      }
      monthGroups[month].push(value)
    })

    const monthly = Object.entries(monthGroups)
      .map(([month, values]) => ({
        month: `${parseInt(month)}月`,
        average: (values.reduce((a, b) => a + b, 0) / values.length).toFixed(1),
        min: Math.min(...values),
        max: Math.max(...values),
        days: values.length
      }))
      .sort((a, b) => parseInt(a.month) - parseInt(b.month))

    setMonthlyData(monthly)
    setMonthTableData(monthly)
  }, [aqiData, selectedYear])

  if (!aqiData) {
    return <div className="loading">加载中...</div>
  }

  // 年度平均图表数据
  const yearOption = {
    title: { text: '历年平均 AQI 对比', left: 'center' },
    tooltip: { trigger: 'axis' },
    xAxis: {
      type: 'category',
      data: yearlyAverages.map(d => d.year)
    },
    yAxis: {
      type: 'value',
      name: 'AQI'
    },
    series: [{
      data: yearlyAverages.map(d => parseFloat(d.average)),
      type: 'bar',
      itemStyle: {
        color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
          { offset: 0, color: '#83bff6' },
          { offset: 1, color: '#188df0' }
        ])
      }
    }]
  }

  // 月度趋势图表数据
  const monthOption = {
    title: { text: `${selectedYear}年月度 AQI 趋势`, left: 'center' },
    tooltip: { trigger: 'axis' },
    xAxis: {
      type: 'category',
      data: monthlyData.map(d => d.month)
    },
    yAxis: {
      type: 'value',
      name: 'AQI'
    },
    series: [{
      data: monthlyData.map(d => parseFloat(d.average)),
      type: 'line',
      smooth: true,
      areaStyle: {
        color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
          { offset: 0, color: 'rgba(255, 166, 0, 0.5)' },
          { offset: 1, color: 'rgba(255, 166, 0, 0)' }
        ])
      },
      lineStyle: { color: '#ffa600', width: 3 },
      itemStyle: { color: '#ffa600' }
    }]
  }

  // 表格列定义
  const columns = [
    { title: '月份', dataIndex: 'month', key: 'month' },
    {
      title: '平均 AQI',
      dataIndex: 'average',
      key: 'average',
      sorter: (a, b) => parseFloat(a.average) - parseFloat(b.average),
      render: (val) => <span style={{ fontWeight: 'bold', color: getColorByAQI(val) }}>{val}</span>
    },
    { title: '最低值', dataIndex: 'min', key: 'min' },
    { title: '最高值', dataIndex: 'max', key: 'max' },
    { title: '天数', dataIndex: 'days', key: 'days' }
  ]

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
            options={Object.keys(aqiData).sort().map(year => ({
              label: `${year}年`,
              value: year
            }))}
            size="large"
          />
        </Card>

        {/* 年度卡片 */}
        <Row gutter={[16, 16]} className="year-cards">
          {yearlyAverages.map(({ year, average, min, max, count }) => (
            <Col xs={24} sm={12} md={8} lg={4} key={year}>
              <Card
                className={`year-card ${year === selectedYear ? 'active' : ''}`}
                onClick={() => setSelectedYear(year)}
                hoverable
              >
                <Statistic
                  title={`${year}年`}
                  value={parseFloat(average)}
                  suffix={{
                    '1': '优',
                    '2': '良',
                    '3': '轻度污染',
                    '4': '中度污染',
                    '5': '重度污染'
                  }[getAQILevel(average)] || '未知'}
                  valueStyle={{ color: getColorByAQI(average) }}
                />
                <div className="extra-stats">
                  <span>数据：{count}天</span>
                  <span>范围：{min}-{max}</span>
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

        {/* AQI 说明 */}
        <Card title="AQI 等级说明" className="legend-card">
          <Row gutter={[16, 8]}>
            <Col><span className="legend-item" style={{ background: '#59b61f' }}>0-50 优</span></Col>
            <Col><span className="legend-item" style={{ background: '#eec732' }}>51-100 良</span></Col>
            <Col><span className="legend-item" style={{ background: '#ea8c34' }}>101-150 轻度污染</span></Col>
            <Col><span className="legend-item" style={{ background: '#e95478' }}>151-200 中度污染</span></Col>
            <Col><span className="legend-item" style={{ background: '#b33fba' }}>201-300 重度污染</span></Col>
            <Col><span className="legend-item" style={{ background: '#c92033' }}>300+ 严重污染</span></Col>
          </Row>
        </Card>
      </div>
    </ConfigProvider>
  )
}

// 根据 AQI 值获取颜色（与 AQI 等级说明一致）
function getColorByAQI(aqi) {
  const val = parseFloat(aqi)
  if (val <= 50) return '#59b61f'      // 优
  if (val <= 100) return '#eec732'     // 良
  if (val <= 150) return '#ea8c34'     // 轻度污染
  if (val <= 200) return '#e95478'     // 中度污染
  if (val <= 300) return '#b33fba'     // 重度污染
  return '#c92033'                      // 严重污染
}

// 获取 AQI 等级
function getAQILevel(aqi) {
  const val = parseFloat(aqi)
  if (val <= 50) return '1'
  if (val <= 100) return '2'
  if (val <= 150) return '3'
  if (val <= 200) return '4'
  if (val <= 300) return '5'
  return '6'
}

export default App
