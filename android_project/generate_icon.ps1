Add-Type -AssemblyName System.Drawing

function Create-ZenBell-Icon([int]$size, [string]$outPath) {
    $bmp = New-Object System.Drawing.Bitmap($size, $size)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality

    # 1. Background: Deep obsidian rounded square / circle
    $g.Clear([System.Drawing.Color]::Transparent)
    
    $bgBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
        (New-Object System.Drawing.PointF(0, 0)),
        (New-Object System.Drawing.PointF($size, $size)),
        [System.Drawing.Color]::FromArgb(255, 13, 17, 23),
        [System.Drawing.Color]::FromArgb(255, 22, 32, 46)
    )
    $margin = [float]($size * 0.04)
    $circleSize = [float]($size - (2 * $margin))
    $g.FillEllipse($bgBrush, $margin, $margin, $circleSize, $circleSize)

    # 2. Golden Zen Outer Ring (Ensō Ring)
    $goldPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(180, 212, 175, 55), [float]($size * 0.04))
    $g.DrawEllipse($goldPen, [float]($margin + $size * 0.04), [float]($margin + $size * 0.04), [float]($circleSize - $size * 0.08), [float]($circleSize - $size * 0.08))

    # 3. Golden Bell Shape
    # Scaled coordinates based on size
    $cx = [float]($size / 2.0)
    $cy = [float]($size / 2.0)

    # Bell Top Handle
    $handlePen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(255, 255, 215, 0), [float]($size * 0.05))
    $handleRect = New-Object System.Drawing.RectangleF([float]($cx - $size * 0.09), [float]($cy - $size * 0.32), [float]($size * 0.18), [float]($size * 0.14))
    $g.DrawArc($handlePen, $handleRect, 180, 180)

    # Bell Body Path
    $bellPath = New-Object System.Drawing.Drawing2D.GraphicsPath
    
    # Top of bell
    $topW = [float]($size * 0.14)
    $topY = [float]($cy - $size * 0.22)
    # Mid bell
    $midW = [float]($size * 0.25)
    $midY = [float]($cy + $size * 0.05)
    # Bottom rim
    $botW = [float]($size * 0.32)
    $botY = [float]($cy + $size * 0.18)

    $bellPath.AddLine([float]($cx - $topW), $topY, [float]($cx + $topW), $topY)
    $bellPath.AddBezier([float]($cx + $topW), $topY, [float]($cx + $midW), $midY, [float]($cx + $botW), [float]($botY - $size * 0.04), [float]($cx + $botW), $botY)
    $bellPath.AddBezier([float]($cx + $botW), $botY, $cx, [float]($botY + $size * 0.04), [float]($cx - $botW), $botY, [float]($cx - $botW), $botY)
    $bellPath.AddBezier([float]($cx - $botW), $botY, [float]($cx - $botW), [float]($botY - $size * 0.04), [float]($cx - $midW), $midY, [float]($cx - $topW), $topY)
    $bellPath.CloseFigure()

    $goldBellBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
        (New-Object System.Drawing.PointF($cx, $topY)),
        (New-Object System.Drawing.PointF($cx, $botY)),
        [System.Drawing.Color]::FromArgb(255, 255, 230, 110),
        [System.Drawing.Color]::FromArgb(255, 184, 134, 11)
    )
    $g.FillPath($goldBellBrush, $bellPath)

    # Bell outline
    $bellOutlinePen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(255, 255, 240, 170), [float]($size * 0.025))
    $g.DrawPath($bellOutlinePen, $bellPath)

    # 4. Bell Clapper (Bottom center striker)
    $clapperBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 255, 215, 0))
    $clapperR = [float]($size * 0.065)
    $g.FillEllipse($clapperBrush, [float]($cx - $clapperR), [float]($botY + $size * 0.01), [float]($clapperR * 2), [float]($clapperR * 2))

    # 5. Stylized 'Z' on the Bell
    $fontFamily = New-Object System.Drawing.FontFamily("Arial")
    $fontSize = [float]($size * 0.17)
    $font = New-Object System.Drawing.Font($fontFamily, $fontSize, [System.Drawing.FontStyle]::Bold)
    $zBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(240, 13, 17, 23))
    
    $sf = New-Object System.Drawing.StringFormat
    $sf.Alignment = [System.Drawing.StringAlignment]::Center
    $sf.LineAlignment = [System.Drawing.StringAlignment]::Center
    
    $textRect = New-Object System.Drawing.RectangleF([float]($cx - $size * 0.2), [float]($cy - $size * 0.12), [float]($size * 0.4), [float]($size * 0.25))
    $g.DrawString("Z", $font, $zBrush, $textRect, $sf)

    # 6. Save PNG
    $parentDir = Split-Path -Parent $outPath
    if (-not (Test-Path $parentDir)) {
        New-Item -ItemType Directory -Path $parentDir -Force | Out-Null
    }
    $bmp.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)

    $g.Dispose()
    $bmp.Dispose()
    Write-Host "Created icon: $outPath ($size x $size)"
}

$baseRes = "D:\ANTIGRAVITY\New App\Mindfulness Bell\android_project\res"

Create-ZenBell-Icon 48  "$baseRes\mipmap-mdpi\ic_launcher.png"
Create-ZenBell-Icon 72  "$baseRes\mipmap-hdpi\ic_launcher.png"
Create-ZenBell-Icon 96  "$baseRes\mipmap-xhdpi\ic_launcher.png"
Create-ZenBell-Icon 144 "$baseRes\mipmap-xxhdpi\ic_launcher.png"
Create-ZenBell-Icon 192 "$baseRes\mipmap-xxxhdpi\ic_launcher.png"

# Also save a high-res web favicon / logo in the web root
Create-ZenBell-Icon 192 "D:\ANTIGRAVITY\New App\Mindfulness Bell\logo.png"

Write-Host "ALL ZENBELL ICONS GENERATED SUCCESSFULLY!" -ForegroundColor Green
