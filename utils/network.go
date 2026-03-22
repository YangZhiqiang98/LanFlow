package utils

import (
	"fmt"
	"net"
)

type NetworkInfo struct {
	Name string
	IP   string
}

func GetLocalIPs() ([]NetworkInfo, error) {
	var result []NetworkInfo

	ifaces, err := net.Interfaces()
	if err != nil {
		return nil, err
	}

	for _, iface := range ifaces {
		if iface.Flags&net.FlagUp == 0 || iface.Flags&net.FlagLoopback != 0 {
			continue
		}

		addrs, err := iface.Addrs()
		if err != nil {
			continue
		}

		for _, addr := range addrs {
			var ip net.IP
			switch v := addr.(type) {
			case *net.IPNet:
				ip = v.IP
			case *net.IPAddr:
				ip = v.IP
			}

			if ip != nil && ip.To4() != nil {
				result = append(result, NetworkInfo{
					Name: iface.Name,
					IP:   ip.String(),
				})
			}
		}
	}

	return result, nil
}

func GetDefaultIP() (string, error) {
	ips, err := GetLocalIPs()
	if err != nil {
		return "", err
	}
	if len(ips) == 0 {
		return "", fmt.Errorf("no local IP found")
	}
	return ips[0].IP, nil
}