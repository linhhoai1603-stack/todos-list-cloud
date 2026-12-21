variable "monitoring" {
  type        = bool
  default     = false
  description = "Enable CloudWatch dashboard and rollback alarms"
}
locals {
  observe = var.monitoring || var.blue_green
  signals = {
    errors  = { metric = "HTTPCode_Target_5XX_Count", threshold = 5, stat = "Sum" }
    latency = { metric = "TargetResponseTime", threshold = 2, stat = "p95" }
  }
}
resource "aws_cloudwatch_metric_alarm" "release" {
  for_each            = local.observe ? local.signals : {}
  alarm_name          = "${local.name}-${each.key}"
  namespace           = "AWS/ApplicationELB"
  metric_name         = each.value.metric
  dimensions          = { LoadBalancer = aws_lb.app.arn_suffix }
  statistic           = each.key == "errors" ? each.value.stat : null
  extended_statistic  = each.key == "latency" ? each.value.stat : null
  comparison_operator = "GreaterThanOrEqualToThreshold"
  threshold           = each.value.threshold
  period              = 60
  evaluation_periods  = 2
  treat_missing_data  = "notBreaching"
}
resource "aws_cloudwatch_dashboard" "app" {
  count          = local.observe ? 1 : 0
  dashboard_name = local.name
  dashboard_body = jsonencode({
    widgets = [for i, key in sort(keys(local.signals)) : {
      type   = "metric"
      x      = i * 12
      y      = 0
      width  = 12
      height = 6
      properties = {
        region      = var.region
        title       = local.signals[key].metric
        view        = "timeSeries"
        period      = 60
        stat        = local.signals[key].stat
        metrics     = [["AWS/ApplicationELB", local.signals[key].metric, "LoadBalancer", aws_lb.app.arn_suffix]]
        annotations = { horizontal = [{ value = local.signals[key].threshold }] }
      }
    }]
  })
}
output "alb_dimension" { value = aws_lb.app.arn_suffix }
