package com.carepath.service;

import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.stereotype.Component;

import com.carepath.contracts.IPaymentGateway;
import com.carepath.contracts.IPaymentGateway.PaymentProvider;

@Component
public class PaymentGatewayFactory {

    private final Map<PaymentProvider, IPaymentGateway> gateways;

    public PaymentGatewayFactory(List<IPaymentGateway> gatewayList) {
        this.gateways = gatewayList.stream()
            .collect(Collectors.toMap(IPaymentGateway::getProvider, Function.identity()));
    }

    public IPaymentGateway getGateway(PaymentProvider provider) {
        IPaymentGateway gateway = gateways.get(provider);
        if (gateway == null) {
            throw new IllegalArgumentException("Unsupported payment provider: " + provider);
        }
        return gateway;
    }
}

